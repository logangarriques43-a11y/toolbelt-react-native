/** One thing in the weekly plan: its picture and words, when it goes, and Stop / Edit / Approve. */

import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Share, StyleSheet, View } from 'react-native';

import { decidePlanItem, editPlanItem, getPostWords, markPlanItemPosted } from '@/api/marketing';
import { PictureShapes } from '@/components/marketing/picture-shapes';
import { SettingsFormField } from '@/components/settings-form-field';
import { ActionError, Body, Card, openPage } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingRole, type useMarketingAction } from '@/hooks/use-marketing';
import {
  count,
  editableFields,
  friendlyDay,
  planItemLine,
  planItemState,
  previewWords,
  type PlanField,
  type PlanItem,
  type PlanRules,
} from '@/lib/marketing';
import { IS_WEB } from '@/lib/platform';

export function PlanItemCard({ item, action, rules, current }: {
  item: PlanItem;
  action: ReturnType<typeof useMarketingAction>;
  rules: PlanRules;
  /** In this week's plan, where approving an email sends it. */
  current: boolean;
}) {
  const { run, busy } = action;
  const who = useMarketingRole();
  const state = planItemState(item, who);
  const [editing, setEditing] = useState(false);
  const [shapes, setShapes] = useState(false);
  const isPost = item.type === 'post';
  const words = item.payload;

  const act = (name: string, work: () => Promise<unknown>) => void run(`${name}-${item.id}`, work);
  const loading = (name: string) => busy === `${name}-${item.id}`;

  const copy = () =>
    act('copy', async () => {
      const { text } = await getPostWords(item.id);
      // Some browsers refuse to copy this long after the tap: show the words instead.
      const copied = await Clipboard.setStringAsync(text).catch(() => false);
      Alert.alert(copied ? 'Copied' : 'Copy these words', copied ? 'Paste it into any app, then add the picture.' : text);
    });
  const share = () =>
    act('share', async () => {
      const { text } = await getPostWords(item.id);
      await Share.share({ message: text });
    });
  const posted = () =>
    Alert.alert('You posted it yourself?', 'ToolBelt won’t post it again.', [
      { text: 'Not yet', style: 'cancel' },
      { text: 'Yes, I posted it', onPress: () => act('posted', () => markPlanItemPosted(item.id)) },
    ]);

  return (
    <Card title={item.title}>
      <Body strong>{planItemLine(item, state.label, who.isOwner, rules, new Date())}</Body>
      {isPost && item.postOn && !['sent', 'stopped'].includes(state.label) ? <Body small>{`Set for ${friendlyDay(item.postOn)}`}</Body> : null}
      {item.blockedReason && state.label !== 'sent' ? <Body small>{item.blockedReason}</Body> : null}

      {editing ? (
        <EditWords item={item} action={action} restarts={['scheduled', 'untold'].includes(state.label) ? rules.previewHours : null} onDone={() => setEditing(false)} />
      ) : (
        <>
          {item.imageUrl ? (
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.picture}
              contentFit="contain"
              accessibilityLabel={words.headline ? `Post picture that says: ${words.headline}` : 'Post picture'}
            />
          ) : isPost && words.headline && (state.label !== 'sent' && state.label !== 'stopped') ? (
            <Body small>The picture is being made. It shows up here in a few minutes.</Body>
          ) : null}
          {isPost && item.imageUrl && words.headline && state.label !== 'stopped' ? (
            <>
              <ThemedButton title={shapes ? 'Hide other shapes' : 'Get it in other shapes'} kind="quiet" onPress={() => setShapes((on) => !on)} />
              {shapes ? <PictureShapes itemId={item.id} headline={words.headline} /> : null}
            </>
          ) : null}
          {isPost ? null : <Body small>{item.summary}</Body>}
          {words.subject ? <Body strong>{previewWords(words.subject)}</Body> : null}
          {words.body ? <Body>{previewWords(words.body)}</Body> : null}
          {state.canApprove && current && item.type === 'winback' && item.audienceCount ? (
            <Body small>{`Approving sends this to ${count(item.audienceCount, 'client')} within a few minutes.`}</Body>
          ) : null}

          <View style={styles.buttons}>
            {state.canStop ? (
              <ThemedButton title="Stop" kind="quiet" style={styles.button} loading={loading('reject')} disabled={busy !== null}
                onPress={() => act('reject', () => decidePlanItem(item.id, 'reject'))} />
            ) : null}
            {state.canEdit ? (
              <ThemedButton title="Edit" kind="quiet" style={styles.button} disabled={busy !== null} onPress={() => setEditing(true)} />
            ) : null}
            {state.canApprove ? (
              <ThemedButton title={state.label === 'stopped' ? 'Use it after all' : 'Approve now'} style={styles.button}
                loading={loading('approve')} disabled={busy !== null} onPress={() => act('approve', () => decidePlanItem(item.id, 'approve'))} />
            ) : null}
          </View>

          {state.canShare ? (
            <>
              <Body small>Want to post it yourself, on any app?</Body>
              <View style={styles.buttons}>
                <ThemedButton title="Copy the words" kind="quiet" style={styles.button} loading={loading('copy')} disabled={busy !== null} onPress={copy} />
                {IS_WEB ? null : (
                  <ThemedButton title="Share" kind="quiet" style={styles.button} loading={loading('share')} disabled={busy !== null} onPress={share} />
                )}
                {item.imageUrl ? (
                  <ThemedButton title="Open the picture" kind="quiet" style={styles.button} onPress={() => openPage(item.imageUrl!)} />
                ) : null}
                <ThemedButton title="I posted it" kind="quiet" style={styles.button} loading={loading('posted')} disabled={busy !== null} onPress={posted} />
              </View>
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}

function EditWords({ item, action, restarts, onDone }: {
  item: PlanItem;
  action: ReturnType<typeof useMarketingAction>;
  /** Hours the wait starts over for when it would go ahead by itself. */
  restarts: number | null;
  onDone: () => void;
}) {
  const { run, busy, error } = action;
  const fields = editableFields(item);
  const [draft, setDraft] = useState<Partial<Record<PlanField, string>>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, item.payload[f.key] ?? ''])),
  );
  const empty = fields.find((f) => !draft[f.key]?.trim());
  const save = async () => {
    if (await run(`edit-${item.id}`, () => editPlanItem(item.id, draft))) onDone();
  };
  return (
    <View style={styles.form}>
      {fields.map((f) => (
        <SettingsFormField
          key={f.key}
          label={f.label}
          placeholder={f.label}
          value={draft[f.key] ?? ''}
          onChangeText={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
          multiline={f.key === 'body'}
          maxLength={f.max}
          error={empty?.key === f.key ? 'This can’t be empty.' : undefined}
        />
      ))}
      {Object.values(item.payload).some((v) => typeof v === 'string' && v.includes('{{')) ? (
        <Body small>{'Leave the parts in {{ }} as they are. ToolBelt fills them in, like the client’s first name.'}</Body>
      ) : null}
      {item.payload.headline !== undefined ? <Body small>Changing the words on the picture makes a new picture in a few minutes.</Body> : null}
      {restarts ? <Body small>{`Saving starts the ${restarts}-hour wait again.`}</Body> : null}
      <ActionError message={error} />
      <View style={styles.buttons}>
        <ThemedButton title="Cancel" kind="quiet" style={styles.button} onPress={onDone} />
        <ThemedButton title="Save" style={styles.button} disabled={!!empty} loading={busy === `edit-${item.id}`} onPress={() => void save()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Post pictures are 1080 × 1350.
  picture: { width: '100%', maxWidth: 280, aspectRatio: 4 / 5, alignSelf: 'center', borderRadius: 12 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flexGrow: 1 },
  form: { gap: 14 },
});
