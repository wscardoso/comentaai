export function BrandMark({
  size = 40,
  className = '',
  alt = '',
}: {
  size?: number;
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src="/brand/mark.png"
      alt={alt}
      width={size}
      height={size}
      className={`rounded-lg ${className}`.trim()}
    />
  );
}

export function BrandLockup({ name }: { name: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <BrandMark size={44} />
      <p className="text-xl font-semibold text-[#111827]">{name}</p>
    </div>
  );
}
