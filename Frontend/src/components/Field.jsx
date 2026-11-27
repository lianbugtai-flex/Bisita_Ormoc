export default function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-mist bg-white px-4 py-3 text-base outline-none transition placeholder:text-deep-sea/40 focus:border-ocean focus:ring-2 focus:ring-ocean/20"
      />
    </label>
  );
}
