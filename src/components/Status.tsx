import type { Status as Kind } from '../data.ts';
import { useRoute } from '../lib/router.tsx';

export const Status = ({ kind }: { kind: Kind }) => {
  const { t } = useRoute();
  return <span className="status" data-kind={kind}>{t.status[kind]}</span>;
};
