import { IdentityPicker } from '@/components/layout/IdentityPicker';

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-gray-50 p-5">
      <section className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-primary-dark">模块开发工作台</h1>
        <p className="mb-7 mt-2 text-sm text-gray-600">选择一个示例身份，体验该角色可用的模块。</p>
        <IdentityPicker />
      </section>
    </main>
  );
}
