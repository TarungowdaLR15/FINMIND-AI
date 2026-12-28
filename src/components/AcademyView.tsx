import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { ACADEMY_LESSONS } from '../shared/academyCurriculum.ts';
import type { ExplanationLevel, LearningProgressItem, NavSection } from '../shared/types.ts';
import { ErrorBanner, Panel, SectionHeader } from './UiPrimitives.tsx';

export function AcademyView({ onNavigate }: { onNavigate: (target: NavSection) => void }) {
  const [progress, setProgress] = useState<LearningProgressItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState(ACADEMY_LESSONS[0].slug);
  const [depth, setDepth] = useState<ExplanationLevel>('simple');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProgress = async () => {
    try {
      const res = await authFetch('/api/learning/progress');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load progress.');
      setProgress(json.progress || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load learning progress.');
    }
  };

  useEffect(() => {
    loadProgress();
  }, []);

  const lesson = ACADEMY_LESSONS.find((l) => l.slug === selectedSlug) ?? ACADEMY_LESSONS[0];
  const progressMap = new Map(progress.map((p) => [p.lessonSlug, p]));
  const completedCount = progress.filter((p) => p.completed).length;
  const activeProgress = progressMap.get(lesson.slug);

  const selectLesson = (slug: string) => {
    setSelectedSlug(slug);
    setAnswers({});
    setQuizSubmitted(false);
  };

  const handleCompleteLesson = async () => {
    setSaving(true);
    setError(null);
    try {
      const quizTotal = lesson.quiz.length;
      const quizScore = lesson.quiz.reduce(
        (sum, q) => sum + (answers[q.id] === q.correctIndex ? 1 : 0),
        0
      );
      setQuizSubmitted(true);

      const res = await authFetch('/api/learning/progress', {
        method: 'POST',
        body: JSON.stringify({
          lessonSlug: lesson.slug,
          completed: true,
          quizScore: Object.keys(answers).length > 0 ? quizScore : undefined,
          quizTotal: Object.keys(answers).length > 0 ? quizTotal : undefined,
        }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || 'Could not save lesson progress.');
      }
      await loadProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save progress.');
    } finally {
      setSaving(false);
    }
  };

  const explanationText =
    depth === 'simple'
      ? lesson.simpleExplanation
      : depth === 'detailed'
        ? lesson.detailedExplanation
        : lesson.professionalExplanation;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Financial Academy"
        subtitle="Ten progressive levels from budgeting basics to macroeconomics and risk budgeting. Switch explanation depth anytime."
        action={
          <div className="flex items-center gap-3">
            <span className="font-num text-xs text-[#91A2B9]">
              {completedCount} / {ACADEMY_LESSONS.length} completed
            </span>
            <button
              type="button"
              onClick={() => onNavigate('intelligence')}
              className="rounded-lg border border-[#26364C] bg-[#101A2A] px-3.5 py-2 text-xs font-medium text-[#EDF4FF] hover:bg-[#162338] cursor-pointer whitespace-nowrap"
            >
              Ask AI Tutor
            </button>
          </div>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Curriculum Sidebar */}
        <Panel className="p-4 lg:col-span-4 space-y-1">
          {ACADEMY_LESSONS.map((l) => {
            const done = progressMap.get(l.slug)?.completed;
            const active = l.slug === lesson.slug;
            return (
              <button
                key={l.slug}
                type="button"
                onClick={() => selectLesson(l.slug)}
                className={`flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#162338] text-[#EDF4FF]'
                    : 'text-[#91A2B9] hover:bg-[#162338]/50 hover:text-[#EDF4FF]'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-num text-[11px] text-[#35BFFF]">
                    Level {l.level} · {l.category} · {l.durationMinutes} min
                  </p>
                  <p className="mt-0.5 text-sm font-medium truncate">{l.title}</p>
                </div>
                {done ? (
                  <CheckCircle2
                    className="mt-1 h-4 w-4 shrink-0 text-[#20C997]"
                    aria-label="Completed"
                  />
                ) : null}
              </button>
            );
          })}
        </Panel>

        {/* Lesson Content */}
        <Panel className="p-6 lg:col-span-8 space-y-6">
          <div className="flex flex-col gap-3 border-b border-[#26364C]/70 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs text-[#35BFFF]">
                Level {lesson.level} · {lesson.category} · {lesson.durationMinutes} min
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#EDF4FF]">
                {lesson.title}
              </h2>
              <p className="mt-1 text-sm text-[#91A2B9]">{lesson.subtitle}</p>
            </div>

            <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#26364C] bg-[#0B1220] p-1">
              {(['simple', 'detailed', 'professional'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDepth(level)}
                  className={`rounded px-2.5 py-1 text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                    depth === level ? 'bg-[#162338] text-[#EDF4FF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
              Concept explanation ({depth})
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#CBD7E6]">{explanationText}</p>
          </div>

          {lesson.formula ? (
            <div className="rounded-xl border border-[#26364C] bg-[#0B1220] p-4">
              <p className="text-xs text-[#91A2B9]">{lesson.formula.label}</p>
              <p className="mt-1 font-num text-sm font-medium text-[#35BFFF]">
                {lesson.formula.expression}
              </p>
              <p className="mt-1.5 text-xs text-[#91A2B9]">{lesson.formula.note}</p>
            </div>
          ) : null}

          <div>
            <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">Real-world example</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#CBD7E6]">{lesson.example}</p>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">Key terminology</h3>
            <dl className="mt-2 divide-y divide-[#26364C]/60 rounded-xl border border-[#26364C] bg-[#0B1220]">
              {lesson.keyTerms.map((t) => (
                <div key={t.term} className="px-4 py-3">
                  <dt className="text-xs font-semibold text-[#EDF4FF]">{t.term}</dt>
                  <dd className="mt-0.5 text-xs text-[#91A2B9]">{t.definition}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Quiz */}
          <div className="border-t border-[#26364C]/70 pt-5 space-y-4">
            <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">Quick check quiz</h3>
            {lesson.quiz.map((q, qIdx) => {
              const selected = answers[q.id];
              const isCorrect = selected === q.correctIndex;
              return (
                <div key={q.id} className="rounded-xl border border-[#26364C] bg-[#0B1220] p-4">
                  <p className="text-sm font-medium text-[#EDF4FF]">
                    {qIdx + 1}. {q.question}
                  </p>
                  <div className="mt-3 space-y-2">
                    {q.options.map((opt, optIdx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                          setQuizSubmitted(false);
                        }}
                        className={`block w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          selected === optIdx
                            ? 'border-[#35BFFF] bg-[#35BFFF]/15 text-[#EDF4FF]'
                            : 'border-[#26364C] text-[#CBD7E6] hover:bg-[#162338]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {quizSubmitted && selected !== undefined ? (
                    <p
                      className={`mt-3 text-xs ${
                        isCorrect ? 'text-[#20C997]' : 'text-[#FF5968]'
                      }`}
                    >
                      {isCorrect ? 'Correct — ' : 'Review — '}
                      {q.explanation}
                    </p>
                  ) : null}
                </div>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-[#91A2B9]">
                {activeProgress?.completed
                  ? `Completed${
                      activeProgress.quizScore !== null && activeProgress.quizTotal !== null
                        ? ` · Best recorded quiz: ${activeProgress.quizScore}/${activeProgress.quizTotal}`
                        : ''
                    }`
                  : 'Complete this lesson to persist your learning streak.'}
              </p>
              <button
                type="button"
                onClick={handleCompleteLesson}
                disabled={saving}
                className="rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {saving ? 'Saving...' : 'Submit Quiz & Mark Complete'}
              </button>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
