/**
 * Research → Import patients. Three steps, coordinators only:
 *   1. source type + CSV file (checked against 10 MB before upload)
 *   2. column mapping: header → field, low-confidence hints, sample values
 *   3. run → plain-language summary of what the import did
 *
 * PATIENT DATA: the CSV text lives only in the upload handler's local
 * variable and is dropped once sent. Samples, mapping and results stay in
 * this component's state, which goes away when the screen closes. Nothing
 * here is written to AsyncStorage / localStorage or the query cache.
 */

import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { createImport, runImport, uploadImportFile } from '@/api/research';
import { DashboardGradient } from '@/components/dashboard-gradient';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { CsvFilePicker, type PickedCsv } from '@/components/research/csv-file-picker';
import { FieldSelect } from '@/components/research/field-select';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useResearchAccess } from '@/hooks/use-cell';
import { ApiError, errorMessage } from '@/lib/api-client';
import {
  buildMappingPayload,
  fileSizeProblem,
  importSummaryLines,
  initialMapping,
  isLowConfidence,
  mappingProblem,
  problemLines,
  sampleValues,
  SOURCE_KINDS,
  utf8ByteLength,
  type CanonicalField,
  type ColumnMapping,
  type FileUploadResult,
  type ImportJob,
  type SourceKind,
} from '@/lib/research-import';
import { useIsDesktop } from '@/lib/use-desktop';
import { iOSColors } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';

type Step = 'source' | 'mapping' | 'summary';

interface Upload {
  fileName: string;
  result: FileUploadResult;
}

export default function ResearchImport() {
  const theme = useAppTheme();
  const router = useRouter();
  const desktop = useIsDesktop();
  const access = useResearchAccess();

  const [step, setStep] = useState<Step>('source');
  const [sourceKind, setSourceKind] = useState<SourceKind | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [result, setResult] = useState<ImportJob | null>(null);

  // Samples and results live only in this component's state, which React
  // drops when the screen closes. Answers that arrive after that are ignored
  // so nothing is held by a closed screen.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reset = () => {
    setStep('source');
    setUpload(null);
    setMapping({});
    setTouched(new Set());
    setResult(null);
    setError(null);
  };

  const onPick = async (file: PickedCsv) => {
    if (!sourceKind) return;
    setError(null);
    const early = fileSizeProblem(file.size);
    if (early) {
      setError(early);
      return;
    }
    setBusy('Reading the file…');
    try {
      // Local only: never put the CSV text in state or storage.
      let text: string | null = await file.readText();
      const late = fileSizeProblem(utf8ByteLength(text));
      if (late) throw new Error(late);
      setBusy('Uploading…');
      const job = await createImport(sourceKind, file.name);
      const res = await uploadImportFile(job.id, text);
      text = null;
      if (!mounted.current) return;
      const headers = res.job.headers ?? [];
      if (headers.length === 0) throw new Error("This file has no column headers. Check it's a CSV with a header row.");
      setUpload({ fileName: file.name, result: res });
      setMapping(initialMapping(headers, res.mapping));
      setTouched(new Set());
      setStep('mapping');
    } catch (e) {
      if (!mounted.current) return;
      setError(
        e instanceof ApiError && e.status === 413
          ? 'This file is larger than 10 MB. Split it into smaller files and import each one.'
          : errorMessage(e, "Couldn't upload the file."),
      );
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const headers = upload?.result.job.headers ?? [];
  const localProblem = upload ? mappingProblem(mapping) : null;

  const run = async () => {
    if (!upload) return;
    setError(null);
    setBusy('Importing…');
    try {
      const job = await runImport(upload.result.job.id, buildMappingPayload(headers, mapping));
      if (!mounted.current) return;
      setResult(job);
      setUpload(null); // samples no longer needed
      setStep('summary');
    } catch (e) {
      // A 400 is a mapping the server won't run; the job stays runnable.
      if (mounted.current) setError(errorMessage(e, "Couldn't run the import."));
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const setField = (header: string, field: CanonicalField | null) => {
    setMapping((m) => ({ ...m, [header]: field }));
    setTouched((t) => new Set(t).add(header));
  };

  let content: ReactNode;
  if (!access.available) {
    content = <Notice text="Research isn't available for this account." />;
  } else if (access.level !== 'coordinate') {
    content = <Notice text="Only research coordinators can import patients." />;
  } else if (step === 'source') {
    content = (
      <>
        <StepTitle n={1} title="Choose the file" />
        <Text style={[styles.lead, { color: theme.secondaryText }]}>Where does this file come from?</Text>
        <View style={[styles.kinds, desktop && styles.kindsRow]}>
          {SOURCE_KINDS.map((k) => {
            const selected = sourceKind === k.value;
            return (
              <Pressable
                key={k.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setSourceKind(k.value)}
                style={[
                  styles.kind,
                  theme.card,
                  desktop && styles.kindDesktop,
                  selected && { borderColor: theme.accent, borderWidth: 2, backgroundColor: theme.accentSoft },
                ]}>
                <View style={styles.kindHead}>
                  <Icon name={selected ? 'checkmark.circle.fill' : 'checkmark.circle'} size={18} color={selected ? theme.accent : theme.tertiaryText} />
                  <Text style={[styles.kindTitle, { color: theme.primaryText }]}>{k.label}</Text>
                </View>
                <Text style={[styles.kindDetail, { color: theme.secondaryText }]}>{k.detail}</Text>
              </Pressable>
            );
          })}
        </View>
        {sourceKind ? (
          busy ? (
            <Busy text={busy} />
          ) : (
            <CsvFilePicker onPick={onPick} />
          )
        ) : (
          <Text style={[styles.hint, { color: theme.secondaryText }]}>Pick a source to choose a file.</Text>
        )}
      </>
    );
  } else if (step === 'mapping' && upload) {
    const { result: res } = upload;
    content = (
      <>
        <StepTitle n={2} title="Match the columns" />
        <Text style={[styles.lead, { color: theme.secondaryText }]}>
          {upload.fileName} · {(res.job.rowCount ?? 0).toLocaleString('en-US')} rows. Choose what each column holds, or
          &quot;Don&apos;t import&quot;.
        </Text>
        {res.savedMapping ? (
          <View style={[styles.note, { backgroundColor: theme.accentSoft }]}>
            <Icon name="info.circle.fill" size={16} color={theme.accent} />
            <Text style={[styles.noteText, { color: theme.primaryText }]}>
              We reused the column choices you saved for this kind of file last time. Check them before running.
            </Text>
          </View>
        ) : null}

        {desktop ? (
          <View style={[theme.card, styles.table]}>
            <View style={[styles.tr, styles.th, { borderBottomColor: theme.divider }]}>
              <Text style={[styles.colHeader, styles.thText, { color: theme.secondaryText }]}>Column in file</Text>
              <Text style={[styles.colSample, styles.thText, { color: theme.secondaryText }]}>Sample values</Text>
              <Text style={[styles.colField, styles.thText, { color: theme.secondaryText }]}>Import as</Text>
            </View>
            {headers.map((h, i) => (
              <View
                key={h}
                style={[styles.tr, i < headers.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.divider }]}>
                <Text style={[styles.colHeader, styles.headerName, { color: theme.primaryText }]}>{h}</Text>
                <View style={styles.colSample}>
                  <Samples values={sampleValues(res.sample, h)} />
                </View>
                <View style={styles.colField}>
                  <FieldSelect value={mapping[h] ?? null} onChange={(f) => setField(h, f)} label={`Import column ${h} as`} />
                  {!touched.has(h) && isLowConfidence(h, res.mapping, res.confidence) ? <LowConfidence /> : null}
                </View>
              </View>
            ))}
          </View>
        ) : (
          headers.map((h) => (
            <View key={h} style={[theme.card, styles.mobileRow]}>
              <Text style={[styles.headerName, { color: theme.primaryText }]}>{h}</Text>
              <Samples values={sampleValues(res.sample, h)} />
              <FieldSelect value={mapping[h] ?? null} onChange={(f) => setField(h, f)} label={`Import column ${h} as`} />
              {!touched.has(h) && isLowConfidence(h, res.mapping, res.confidence) ? <LowConfidence /> : null}
            </View>
          ))
        )}

        {localProblem ? <Text style={[styles.hint, { color: iOSColors.orange }]}>{localProblem}</Text> : null}
        {busy ? (
          <Busy text={busy} />
        ) : (
          <View style={styles.actions}>
            <ThemedButton title="Run import" icon="square.and.arrow.down" kind="inverse" onPress={run} disabled={!!localProblem} />
            <ThemedButton title="Choose another file" kind="quiet" onPress={reset} />
          </View>
        )}
      </>
    );
  } else if (step === 'summary' && result) {
    content = <Summary job={result} onAnother={reset} onReview={() => router.replace('/research/duplicates')} onDone={() => router.back()} />;
  } else {
    content = <Notice text="Something went wrong. Start the import again." />;
  }

  return (
    <DashboardGradient>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="Import patients" />
        <ScrollView contentContainerStyle={[styles.body, desktop && styles.wide]}>
          {error ? <ErrorBanner message={error} /> : null}
          {content}
        </ScrollView>
      </SafeAreaView>
    </DashboardGradient>
  );
}

function Summary({
  job,
  onAnother,
  onReview,
  onDone,
}: {
  job: ImportJob;
  onAnother: () => void;
  onReview: () => void;
  onDone: () => void;
}) {
  const theme = useAppTheme();
  const lines = job.counts ? importSummaryLines(job.counts) : [];
  const problems = problemLines(job.problemCounts);
  return (
    <>
      <StepTitle n={3} title="Import finished" />
      {job.fileName ? <Text style={[styles.lead, { color: theme.secondaryText }]}>{job.fileName}</Text> : null}
      <View style={[theme.card, styles.summary]}>
        {lines.map((l) => (
          <View key={l.key} style={styles.summaryRow}>
            <Icon
              name={l.attention ? 'exclamationmark.circle.fill' : 'checkmark.circle.fill'}
              size={18}
              color={l.attention ? iOSColors.orange : theme.accent}
            />
            <Text style={[styles.summaryText, { color: theme.primaryText }]}>{l.text}</Text>
          </View>
        ))}
      </View>
      {problems.length ? (
        <>
          <ThemedSectionHeader title="Problems found" />
          <View style={[theme.card, styles.summary]}>
            {problems.map((p) => (
              <Text key={p} style={[styles.problem, { color: theme.primaryText }]}>
                {p}
              </Text>
            ))}
          </View>
        </>
      ) : null}
      <View style={styles.actions}>
        {job.counts && job.counts.mergeReviews > 0 ? (
          <ThemedButton title="Review possible duplicates" icon="person.2.fill" kind="inverse" onPress={onReview} />
        ) : null}
        <ThemedButton title="Import another file" kind="quiet" onPress={onAnother} />
        <ThemedButton title="Done" kind="quiet" onPress={onDone} />
      </View>
    </>
  );
}

function Samples({ values }: { values: string[] }) {
  const theme = useAppTheme();
  const shown = values.filter(Boolean);
  if (!shown.length) return <Text style={[styles.sample, { color: theme.tertiaryText }]}>(empty in the first rows)</Text>;
  return (
    <View style={styles.samples}>
      {shown.map((v, i) => (
        <Text key={i} style={[styles.sample, { color: theme.secondaryText }]} numberOfLines={1}>
          {v}
        </Text>
      ))}
    </View>
  );
}

function LowConfidence() {
  return (
    <View style={styles.lowRow}>
      <Icon name="exclamationmark.triangle.fill" size={12} color={iOSColors.orange} />
      <Text style={[styles.low, { color: iOSColors.orange }]}>Best guess: please check</Text>
    </View>
  );
}

function StepTitle({ n, title }: { n: number; title: string }) {
  const theme = useAppTheme();
  return (
    <View>
      <Text style={[styles.stepNo, { color: theme.secondaryText }]}>Step {n} of 3</Text>
      <Text style={theme.display(24)}>{title}</Text>
    </View>
  );
}

function Busy({ text }: { text: string }) {
  const theme = useAppTheme();
  return (
    <View style={styles.busy}>
      <ActivityIndicator color={theme.accent} />
      <Text style={{ color: theme.secondaryText }}>{text}</Text>
    </View>
  );
}

function Notice({ text }: { text: string }) {
  const theme = useAppTheme();
  return <Text style={[styles.lead, { color: theme.secondaryText, textAlign: 'center', marginTop: 40 }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: 20, gap: 14, paddingBottom: 48 },
  wide: { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 32 },
  lead: { fontSize: 15 },
  hint: { fontSize: 13 },
  stepNo: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 2 },

  kinds: { gap: 10 },
  kindsRow: { flexDirection: 'row' },
  kind: { padding: 14, gap: 6 },
  kindDesktop: { flex: 1 },
  kindHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kindTitle: { fontSize: 15, fontWeight: '600' },
  kindDetail: { fontSize: 13 },

  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10 },
  noteText: { flex: 1, fontSize: 14 },

  table: { paddingHorizontal: 16 },
  tr: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingVertical: 12 },
  th: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  thText: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  colHeader: { flex: 2 },
  colSample: { flex: 3 },
  colField: { flex: 2, gap: 4 },
  headerName: { fontSize: 15, fontWeight: '600' },
  mobileRow: { padding: 14, gap: 8 },
  samples: { gap: 2 },
  sample: { fontSize: 13 },
  lowRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  low: { fontSize: 12, fontWeight: '500' },

  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },

  summary: { padding: 16, gap: 10 },
  summaryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  summaryText: { flex: 1, fontSize: 15 },
  problem: { fontSize: 14 },
});
