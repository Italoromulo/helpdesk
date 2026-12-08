export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-indigo-600" />
          <h1 className="text-lg font-semibold text-slate-900">SupportDesk</h1>
        </div>
        <p className="text-sm text-slate-500">
          Sistema de gerenciamento de chamados de TI.
        </p>
      </div>
    </div>
  );
}
