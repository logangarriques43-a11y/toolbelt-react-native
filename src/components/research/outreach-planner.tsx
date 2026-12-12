/**
 * Outreach planning for a study's approved matches: pick a channel and a live
 * template, pick patients, and the server says who may be contacted now and
 * who is blocked (and why, and when the window opens).
 *
 * NOTHING IS SENT FROM HERE. The email and SMS providers aren't connected
 * yet; coordinators send by hand and press "Mark as sent", which records the
 * template id + version and status only (never the text).
 *
 * The plan lives in this component's memory and goes when it closes.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { planOutreach, recordOutreach } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Chip, Loading, Notice } from '@/components/research/research-screen';
import { OptionSheet } from '@/components/sheets/option-sheet';
import { ThemedButton } from '@/components/themed';
import { useSession } from '@/context/session';
import { useApprovedMatches, useTemplates } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { formatE164 } from '@/lib/phone';
import {
  TEMPLATE_CHANNELS,
  blockedSummary,
  groupTemplates,
  manualStatuses,
  nextWindowText,
  type OutreachPlan,
  type TemplateChannel,
} from '@/lib/research-outreach';
import { formatCallback, patientName, type Match } from '@/lib/research-studies';
import { iOSColors } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';

export function OutreachPlanner({ studyId, onClose }: { studyId: string; onClose: () => void }) {
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const matches = useApprovedMatches(studyId, true);
  const templates = useTemplates(true);
  const [channel, setChannel] = useState<TemplateChannel>('sms');
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [pickTemplate, setPickTemplate] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [plan, setPlan] = useState<OutreachPlan | null>(null);
  const [recorded, setRecorded] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const live = groupTemplates(templates.data ?? [])
    .filter((g) => g.channel === channel && g.active && (!g.active.studyId || g.active.studyId === studyId))
    .map((g) => g.active!);
  const template = live.find((t) => t.id === templateId) ?? null;
  const byId = new Map<string, Match>((matches.data ?? []).map((m) => [m.id, m]));
  const open = (matches.data ?? []).filter((m) => m.stage !== 'closed');

  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const makePlan = async () => {
    if (!template) return setError('Choose a live template.');
    if (!selected.size) return setError('Choose at least one patient.');
    setBusy('plan');
    setError(null);
    setRecorded({});
    try {
      setPlan(await planOutreach({ studyId, channel, templateId: template.id, matchIds: [...selected] }));
    } catch (e) {
      setError(errorMessage(e, "Couldn't plan the outreach."));
    } finally {
      setBusy(null);
    }
  };

  const record = async (matchId: string, patientId: string, status: string) => {
    if (!plan) return;
    setBusy(matchId);
    setError(null);
    try {
      await recordOutreach({ matchId, patientId, studyId, channel, templateId: plan.template.id, templateVersion: plan.template.version, status });
      setRecorded((r) => ({ ...r, [matchId]: status }));
      void queryClient.invalidateQueries({ queryKey: ['research', uid, 'matches', studyId] });
    } catch (e) {
      setError(errorMessage(e, "Couldn't record it."));
    } finally {
      setBusy(null);
    }
  };

  const name = (matchId: string) => patientName(byId.get(matchId)?.patient);
  const windowText = plan ? nextWindowText(plan) : null;

  return (
    <View style={[theme.card, styles.box]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: theme.primaryText }]}>Plan outreach</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={{ color: theme.accent, fontWeight: '600' }}>Close</Text>
        </Pressable>
      </View>
      <View style={[styles.banner, { backgroundColor: theme.accentSoft }]}>
        <Icon name="info.circle.fill" size={16} color={theme.accent} />
        <Text style={[styles.flex, { color: theme.primaryText }]}>
          Nothing is sent automatically yet. This shows who may be contacted now. Send each message yourself with the
          approved template, then mark it here.
        </Text>
      </View>

      <View style={styles.row}>
        {TEMPLATE_CHANNELS.map((c) => {
          const on = c.value === channel;
          return (
            <Pressable
              key={c.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => {
                setChannel(c.value);
                setTemplateId(null);
                setPlan(null);
              }}
              style={[styles.seg, { borderColor: on ? theme.accent : theme.divider, borderRadius: theme.isEditorial ? 2 : 999 }, on && { backgroundColor: theme.accentSoft }]}>
              <Text style={{ color: theme.primaryText, fontWeight: on ? '700' : '500' }}>{c.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        onPress={() => setPickTemplate(true)}
        style={[styles.select, { backgroundColor: theme.inputBackground, borderRadius: theme.isEditorial ? 2 : 10 }]}>
        <Text style={{ color: template ? theme.primaryText : theme.tertiaryText }}>
          {template ? `${template.name} · v${template.version}` : live.length ? 'Choose a live template' : 'No live template for this channel (Research → Templates)'}
        </Text>
        <Icon name="chevron.down" size={12} color={theme.secondaryText} />
      </Pressable>

      {matches.isLoading ? (
        <Loading />
      ) : !open.length ? (
        <Notice text="No approved patients for this study yet." />
      ) : (
        <View style={styles.list}>
          <Pressable
            onPress={() => setSelected(selected.size === open.length ? new Set() : new Set(open.map((m) => m.id)))}
            style={styles.check}>
            <Icon name={selected.size === open.length ? 'checkmark.circle.fill' : 'checkmark.circle'} size={18} color={theme.accent} />
            <Text style={{ color: theme.primaryText, fontWeight: '600' }}>
              All approved ({open.length}){selected.size ? ` · ${selected.size} chosen` : ''}
            </Text>
          </Pressable>
          {open.map((m) => (
            <Pressable key={m.id} onPress={() => toggle(m.id)} style={styles.check} accessibilityRole="checkbox" accessibilityState={{ checked: selected.has(m.id) }}>
              <Icon name={selected.has(m.id) ? 'checkmark.circle.fill' : 'checkmark.circle'} size={18} color={selected.has(m.id) ? theme.accent : theme.tertiaryText} />
              <Text style={{ color: theme.primaryText }}>{patientName(m.patient)}</Text>
              <Text style={{ color: theme.secondaryText, fontSize: 13 }}>{m.stage}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {error ? <ErrorBanner message={error} /> : null}
      <ThemedButton title="Check who can be contacted" kind="inverse" loading={busy === 'plan'} disabled={!!busy} onPress={() => void makePlan()} style={styles.left} />

      {plan ? (
        <View style={styles.result}>
          {windowText ? <Chip text={windowText} /> : null}
          <Text style={[styles.sub, { color: theme.secondaryText }]}>Ready now ({plan.ready.length})</Text>
          {plan.ready.length === 0 ? <Text style={{ color: theme.secondaryText }}>Nobody can be contacted on this channel right now.</Text> : null}
          {plan.ready.map((r) => (
            <View key={r.matchId} style={styles.readyRow}>
              <Text style={[styles.flex, { color: theme.primaryText }]}>
                {name(r.matchId)}
                {r.phone ? <Text style={{ color: theme.secondaryText }}> · text {formatE164(r.phone)}</Text> : null}
              </Text>
              {recorded[r.matchId] ? (
                <Chip text={`Recorded: ${manualStatuses(channel).find((s) => s.status === recorded[r.matchId])?.label ?? recorded[r.matchId]}`} />
              ) : (
                manualStatuses(channel).map((s) => (
                  <ThemedButton
                    key={s.status}
                    title={s.label}
                    kind="quiet"
                    loading={busy === r.matchId}
                    disabled={!!busy}
                    onPress={() => void record(r.matchId, r.patientId, s.status)}
                  />
                ))
              )}
            </View>
          ))}

          {plan.blocked.length ? (
            <>
              <Text style={[styles.sub, { color: theme.secondaryText }]}>Blocked ({plan.blocked.length})</Text>
              <View style={styles.summary}>
                {blockedSummary(plan.blocked).map((b) => (
                  <Chip key={b.reason} text={`${b.count} · ${b.reason}`} />
                ))}
              </View>
              {plan.blocked.map((b) => (
                <View key={b.matchId} style={styles.blockedRow}>
                  <Icon name="xmark.circle.fill" size={16} color={iOSColors.red} />
                  <Text style={[styles.flex, { color: theme.primaryText }]}>
                    {name(b.matchId)} <Text style={{ color: theme.secondaryText }}>· {b.reason}</Text>
                    {b.nextAllowedAt ? <Text style={{ color: theme.secondaryText }}> · from {formatCallback(b.nextAllowedAt)}</Text> : null}
                  </Text>
                </View>
              ))}
            </>
          ) : null}
        </View>
      ) : null}

      <OptionSheet<string>
        visible={pickTemplate}
        title="Live template"
        options={live.map((t) => ({ label: `${t.name} · v${t.version}`, value: t.id }))}
        selected={templateId ?? ''}
        onSelect={(v) => {
          setTemplateId(v);
          setPlan(null);
        }}
        onClose={() => setPickTemplate(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  left: { alignSelf: 'flex-start' },
  box: { padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 17, fontWeight: '600' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  seg: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7 },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10 },
  list: { gap: 2 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  result: { gap: 8 },
  sub: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 4 },
  readyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  blockedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
