/**
 * "Create prescreen link": a one-time personal link to a published prescreen
 * form, for one patient (and match). The server returns the token once and
 * never stores it, so the full link is shown only here, with a copy button,
 * and dropped from memory when the sheet closes.
 */

import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { createFormLink } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/research/research-screen';
import { ThemedButton } from '@/components/themed';
import { useSession } from '@/context/session';
import { useForms } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { useCellRouteFor } from '@/lib/cell-store';
import { formBaseUrlFrom, formPublicUrl } from '@/lib/research-outreach';
import { useIsDesktop } from '@/lib/use-desktop';
import { useAppTheme } from '@/theme/theme-context';

type Source = 'sms' | 'email';

export function PrescreenLinkButton({
  patientId,
  firstName,
  matchIds,
}: {
  patientId: string;
  firstName: string | null;
  /** The match(es) this link is for, labelled; one is picked when several. */
  matchIds: { id: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ThemedButton title="Create prescreen link" icon="doc.text.fill" kind="quiet" onPress={() => setOpen(true)} />
      {open ? <LinkSheet patientId={patientId} firstName={firstName} matchIds={matchIds} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function LinkSheet({
  patientId,
  firstName,
  matchIds,
  onClose,
}: {
  patientId: string;
  firstName: string | null;
  matchIds: { id: string; label: string }[];
  onClose: () => void;
}) {
  const theme = useAppTheme();
  const desktop = useIsDesktop();
  const { uid } = useSession();
  const route = useCellRouteFor(uid);
  const base = formBaseUrlFrom(route);
  const forms = useForms(true);
  const prescreens = (forms.data ?? []).filter((f) => f.kind === 'prescreen' && f.status === 'published' && f.slug);
  const [formId, setFormId] = useState<string | null>(null);
  const [matchId, setMatchId] = useState<string | null>(matchIds.length === 1 ? matchIds[0].id : null);
  const [source, setSource] = useState<Source>('sms');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The link exists only in this component's memory and goes when it closes.
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const chosenForm = formId ?? (prescreens.length === 1 ? prescreens[0].id : null);

  const create = async () => {
    if (!base) return setError('Forms are only available to health businesses.');
    if (!chosenForm) return setError('Choose a prescreen form.');
    if (matchIds.length > 1 && !matchId) return setError('Choose which study this link is for.');
    setBusy(true);
    setError(null);
    try {
      const res = await createFormLink(chosenForm, { matchId: matchId ?? undefined, patientId, firstName: firstName ?? undefined });
      const slug = res.slug ?? prescreens.find((f) => f.id === chosenForm)?.slug;
      if (!slug) throw new Error('This form has no web address yet.');
      setLink(formPublicUrl(base, slug, { t: res.token, src: source }));
    } catch (e) {
      setError(errorMessage(e, "Couldn't create the link."));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await Clipboard.setStringAsync(link);
      setCopied(true);
    } catch (e) {
      setError(errorMessage(e, "Couldn't copy. Select the link and copy it by hand."));
    }
  };

  const close = () => {
    setLink(null);
    onClose();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close" />
      <View style={[styles.sheet, desktop ? styles.desktop : styles.phone, { backgroundColor: theme.cardBackground, borderRadius: theme.isEditorial ? 2 : 16 }]}>
        <View style={styles.header}>
          <Text style={theme.display(20)}>Prescreen link</Text>
          <Pressable onPress={close} hitSlop={8}>
            <Text style={[styles.done, { color: theme.accent }]}>{link ? 'Done' : 'Cancel'}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          {!base ? (
            <Notice text="Forms are only available to health businesses." />
          ) : link ? (
            <>
              <Text style={[styles.note, { color: theme.primaryText, backgroundColor: theme.accentSoft }]}>
                This link works once and is shown only now. Copy it into your {source === 'sms' ? 'text' : 'email'} before closing.
              </Text>
              <Text selectable style={[styles.link, { color: theme.primaryText, backgroundColor: theme.inputBackground }]}>
                {link}
              </Text>
              <ThemedButton title={copied ? 'Copied' : 'Copy link'} icon={copied ? 'checkmark' : 'doc.on.doc'} kind="inverse" onPress={() => void copy()} style={styles.left} />
            </>
          ) : forms.isLoading ? (
            <Text style={{ color: theme.secondaryText }}>Loading forms…</Text>
          ) : prescreens.length === 0 ? (
            <Notice text="No published prescreen form yet. Create and publish one in Research → Forms." />
          ) : (
            <>
              <Text style={[styles.label, { color: theme.secondaryText }]}>Form</Text>
              {prescreens.map((f) => (
                <Choice key={f.id} label={f.title} selected={chosenForm === f.id} onPress={() => setFormId(f.id)} />
              ))}
              {matchIds.length > 1 ? (
                <>
                  <Text style={[styles.label, { color: theme.secondaryText }]}>Study</Text>
                  {matchIds.map((m) => (
                    <Choice key={m.id} label={m.label} selected={matchId === m.id} onPress={() => setMatchId(m.id)} />
                  ))}
                </>
              ) : null}
              <Text style={[styles.label, { color: theme.secondaryText }]}>You&apos;ll send it by</Text>
              <View style={styles.row}>
                <Choice label="Text message" selected={source === 'sms'} onPress={() => setSource('sms')} />
                <Choice label="Email" selected={source === 'email'} onPress={() => setSource('email')} />
              </View>
              {error ? <ErrorBanner message={error} /> : null}
              <ThemedButton title="Create link" kind="inverse" loading={busy} onPress={() => void create()} style={styles.left} />
            </>
          )}
          {link && error ? <ErrorBanner message={error} /> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} style={styles.choice}>
      <Icon name={selected ? 'checkmark.circle.fill' : 'checkmark.circle'} size={18} color={selected ? theme.accent : theme.tertiaryText} />
      <Text style={{ color: theme.primaryText, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { position: 'absolute', overflow: 'hidden' },
  desktop: { top: '15%', left: '50%', width: 560, marginLeft: -280, maxHeight: '70%' },
  phone: { left: 0, right: 0, bottom: 0, maxHeight: '85%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  done: { fontSize: 16, fontWeight: '600' },
  body: { padding: 16, gap: 10, paddingBottom: 28 },
  label: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 4 },
  row: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  note: { fontSize: 14, padding: 12, borderRadius: 10, overflow: 'hidden' },
  link: { fontSize: 14, padding: 12, borderRadius: 8, overflow: 'hidden' },
  left: { alignSelf: 'flex-start' },
});
