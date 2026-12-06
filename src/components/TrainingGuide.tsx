import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, ChevronDown, ChevronUp, GraduationCap, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export interface TrainingStep {
  id: string;
  title: string;
  description: string;
  href?: string;
  action?: string;
}

interface TrainingGuideProps {
  audience: 'admin' | 'client';
  title: string;
  description: string;
  steps: TrainingStep[];
}

export function TrainingGuide({ audience, title, description, steps }: TrainingGuideProps) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [completed, setCompleted] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    supabase.from('training_progress')
      .select('completed_steps')
      .eq('user_id', user.id)
      .eq('audience', audience)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (loadError) setError(loadError.message);
        else setCompleted(data?.completed_steps || []);
      });
  }, [user, audience]);

  const toggleStep = async (stepId: string) => {
    if (!user) return;
    const next = completed.includes(stepId)
      ? completed.filter((id) => id !== stepId)
      : [...completed, stepId];
    setSaving(true);
    setError('');
    const { error: saveError } = await supabase.from('training_progress').upsert({
      user_id: user.id,
      audience,
      completed_steps: next,
      completed_at: next.length === steps.length ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,audience' });
    if (saveError) setError(saveError.message);
    else setCompleted(next);
    setSaving(false);
  };

  return (
    <section className="bg-white rounded-xl border border-anthracite-200 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="w-full p-5 flex items-center gap-3 text-left hover:bg-anthracite-50"
      >
        <div className="w-10 h-10 rounded-lg bg-petrol-50 flex items-center justify-center">
          <GraduationCap className="w-5 h-5 text-petrol-600" />
        </div>
        <span className="flex-1">
          <strong className="block text-dark-blue-900">{title}</strong>
          <span className="text-sm text-anthracite-500">{completed.length} von {steps.length} Schritten erledigt</span>
        </span>
        {open ? <ChevronUp className="w-5 h-5 text-anthracite-400" /> : <ChevronDown className="w-5 h-5 text-anthracite-400" />}
      </button>
      {open && (
        <div className="border-t border-anthracite-100 p-5">
          <p className="text-sm text-anthracite-600 mb-4">{description}</p>
          {error && <p role="alert" className="text-sm text-red-600 mb-3">Schulungsfortschritt konnte nicht gespeichert werden: {error}</p>}
          <ol className="space-y-3">
            {steps.map((step, index) => {
              const isComplete = completed.includes(step.id);
              return (
                <li key={step.id} className="flex gap-3 rounded-lg border border-anthracite-100 p-3">
                  <span className={`w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-sm font-bold ${isComplete ? 'bg-green-100 text-green-700' : 'bg-anthracite-100 text-anthracite-600'}`}>
                    {isComplete ? <CheckCircle className="w-4 h-4" /> : index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-dark-blue-900">{step.title}</p>
                    <p className="text-sm text-anthracite-500 mt-0.5">{step.description}</p>
                    {step.href && <Link to={step.href} className="inline-block text-sm text-petrol-700 font-medium mt-2">{step.action || 'Öffnen'} →</Link>}
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void toggleStep(step.id)}
                    className="text-xs font-medium text-petrol-700 hover:underline disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : isComplete ? 'Rückgängig' : 'Erledigt'}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
