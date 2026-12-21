import { EmptyState } from '@/components/ui/EmptyState';
export default function WorkspacePage() {
  return (
    <>
      <h1 className="mb-5 text-2xl font-semibold">工作台</h1>
      <div className="rounded-lg border bg-white">
        <EmptyState title="暂无待办" description="接入新模块后，可在这里展示当前身份的待办事项。" />
      </div>
    </>
  );
}
