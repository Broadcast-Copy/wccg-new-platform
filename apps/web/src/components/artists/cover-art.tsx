/** The song's own cover, or a blank sleeve when the artist did not send one. */
export function CoverArt({ src, title, className = "" }: { src?: string; title: string; className?: string }) {
  // Signed links change every hour, so the image optimizer has nothing to keep.
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt={`Cover of ${title}`} className={`aspect-square object-cover ${className}`} />;
  return (
    <div aria-hidden className={`flex aspect-square items-center justify-center bg-[#2a2521] ${className}`}>
      <span className="h-[72%] w-[72%] rounded-full bg-[radial-gradient(circle,#2a2521_0_7%,#c9bfae_7%_30%,#0f0d0c_30%)]" />
    </div>
  );
}
