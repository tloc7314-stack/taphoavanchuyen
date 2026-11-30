import { Link } from 'react-router-dom';
import { Clock, ArrowLeft } from 'lucide-react';

export default function ChoTrienKhaiPage({ moduleInfo }) {
  const Icon = moduleInfo.icon;

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
        <Icon className="h-7 w-7" />
      </div>

      <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
        <Clock className="h-3.5 w-3.5" />
        Phân hệ đang cập nhật
      </div>

      <h2 className="mt-3 text-2xl font-bold text-slate-900">{moduleInfo.label}</h2>
      <p className="mt-2 text-base text-slate-600">{moduleInfo.description}</p>

      <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
        Tính năng này đang được hoàn thiện và sẽ sớm ra mắt trong phiên bản cập nhật tiếp theo.
      </p>

      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Quay về Tổng quan
      </Link>
    </div>
  );
}
