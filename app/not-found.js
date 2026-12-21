import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#121212] text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
      <h1 className="text-3xl font-black tracking-tight">Page not found</h1>
      <p className="text-sm text-neutral-400 max-w-md">
        The track, album, or page you requested could not be found.
      </p>
      <Link
        href="/"
        className="px-5 py-2.5 rounded-lg bg-[#1ed760] text-black font-bold text-xs hover:brightness-110 transition"
      >
        Back to Music Home
      </Link>
    </div>
  );
}
