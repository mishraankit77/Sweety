export default function BrandMark({ size = 'md' }) {
  const className = size === 'sm' ? 'brand-mark brand-mark--sm' : 'brand-mark';
  return (
    <span className={className} aria-hidden="true">
      <svg
        width={size === 'sm' ? 20 : 24}
        height={size === 'sm' ? 20 : 24}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 2.75C12 2.75 6.25 9.5 6.25 14.25a5.75 5.75 0 0 0 11.5 0C17.75 9.5 12 2.75 12 2.75Z"
          fill="currentColor"
          fillOpacity="0.2"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 14.5h1.8l1.15-2.5 1.7 4.5 1.15-2h1.7"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
