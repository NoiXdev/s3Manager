import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { notify } from '../../lib/notify';
import type { SyncPlan } from '../../../main/s3/sync';
import type { SyncPlanVM } from '../../views/types';

function toPlanVM(plan: SyncPlan): SyncPlanVM {
  return {
    toCopy: plan.toCopy,
    upToDate: plan.upToDate,
    bytes: plan.bytesToCopy,
    sample: plan.sample.map(({ relKey, reason }) => ({ relKey, reason })),
  };
}

/**
 * The preview plan. Every `clear` (an endpoint changed, the tab switched) invalidates the plan that is
 * still being computed: its result is dropped instead of being shown for the wrong endpoints.
 */
export function useSyncPlan() {
  const { t } = useTranslation();
  const [plan, setPlan] = useState<SyncPlanVM | null>(null);
  const [planning, setPlanning] = useState(false);
  const epoch = useRef(0);

  const clear = useCallback(() => {
    epoch.current += 1;
    setPlan(null);
    setPlanning(false);
  }, []);
  useEffect(() => () => { epoch.current += 1; }, []);

  const compute = useCallback(
    async (load: () => Promise<SyncPlan>) => {
      const mine = ++epoch.current;
      setPlan(null);
      setPlanning(true);
      try {
        const result = toPlanVM(await load());
        if (epoch.current === mine) setPlan(result);
      } catch (e) {
        if (epoch.current === mine) notify.fromError(t('tasks.failed', { label: t('sync.preview') }), { message: e instanceof Error ? e.message : String(e) });
      } finally {
        if (epoch.current === mine) setPlanning(false);
      }
    },
    [t],
  );

  return { plan, planning, compute, clear };
}
