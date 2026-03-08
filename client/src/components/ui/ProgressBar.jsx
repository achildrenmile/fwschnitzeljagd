export default function ProgressBar({ total, correct, wrong, className = '' }) {
  const pending = total - correct - wrong;

  return (
    <div className={`w-full ${className}`}>
      <div className="flex justify-between text-sm mb-1">
        <span>{correct} von {total} erledigt</span>
        {wrong > 0 && <span className="text-red-400">{wrong} falsch</span>}
      </div>
      <div className="w-full bg-gray-700 rounded-full h-4 flex overflow-hidden">
        {correct > 0 && (
          <div
            className="bg-green-500 h-full transition-all duration-500"
            style={{ width: `${(correct / total) * 100}%` }}
          />
        )}
        {wrong > 0 && (
          <div
            className="bg-red-500 h-full transition-all duration-500"
            style={{ width: `${(wrong / total) * 100}%` }}
          />
        )}
        {pending > 0 && (
          <div
            className="bg-gray-600 h-full transition-all duration-500"
            style={{ width: `${(pending / total) * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}
