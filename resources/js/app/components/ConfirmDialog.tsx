import { useCallback, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, HelpCircle, ShieldCheck } from "lucide-react";
import { t } from "../i18n";

/**
 * Promise-based confirmation pop-up with one or more steps (double confirmation = two steps).
 *
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm([{ title: "Create match?", ... }, { title: "Proceed to payment?", ... }]))) return;
 *   ...
 *   return <>{page}{confirmDialog}</>;
 *
 * Resolves true only if the user confirms every step; Cancel / Back at any step resolves false.
 */
export type ConfirmStep = {
  title: string;
  message?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  tone?: "default" | "danger" | "payment";
};

export function useConfirm(): [(steps: ConfirmStep | ConfirmStep[]) => Promise<boolean>, ReactNode] {
  const [steps, setSteps] = useState<ConfirmStep[] | null>(null);
  const [index, setIndex] = useState(0);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((input: ConfirmStep | ConfirmStep[]) => {
    setSteps(Array.isArray(input) ? input : [input]);
    setIndex(0);
    return new Promise<boolean>((resolve) => { resolver.current = resolve; });
  }, []);

  const finish = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setSteps(null);
  };

  const step = steps?.[index];
  const isLast = steps ? index === steps.length - 1 : true;

  const dialog = step ? (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in duration-150">
        <div className={`h-1.5 ${step.tone === "danger" ? "bg-red-600" : "bg-gradient-to-r from-brand-primary via-brand-primary to-brand-dark"}`} />
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
              step.tone === "danger" ? "bg-red-100 text-red-600"
              : step.tone === "payment" ? "bg-brand-primary/15 text-brand-primary"
              : "bg-slate-100 text-slate-600"
            }`}>
              {step.tone === "danger" ? <AlertTriangle size={22} /> : step.tone === "payment" ? <ShieldCheck size={22} /> : <HelpCircle size={22} />}
            </div>
            <div className="flex-1 min-w-0">
              {steps!.length > 1 && (
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">{t("Step {n} of {total}", { n: index + 1, total: steps!.length })}</p>
              )}
              <h3 className="font-display text-2xl font-bold uppercase italic leading-tight text-brand-dark">{step.title}</h3>
              {step.message && <div className="text-sm text-slate-600 mt-2 space-y-2">{step.message}</div>}
            </div>
          </div>
        </div>
        <div className="px-6 pb-6 flex gap-3">
          <button
            onClick={() => (index > 0 ? setIndex(index - 1) : finish(false))}
            className="flex-1 py-2.5 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50">
            {index > 0 ? t("Back") : step.cancelText ?? t("Cancel")}
          </button>
          <button
            autoFocus
            onClick={() => (isLast ? finish(true) : setIndex(index + 1))}
            className={`flex-1 py-2.5 rounded-xl font-bold text-white shadow-md ${
              step.tone === "danger" ? "bg-red-600 hover:bg-red-700" : "bg-brand-primary hover:bg-brand-red-dark"
            }`}>
            {step.confirmText ?? t(isLast ? "Confirm" : "Continue")}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return [confirm, dialog];
}
