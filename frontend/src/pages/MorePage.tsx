'use client';

export function MorePage() {
  return (
    <div className="relative flex min-h-[72vh] w-full flex-col justify-between overflow-hidden rounded-xl border border-gray-800 bg-[#111827] px-6 py-10 sm:px-12 sm:py-12">
      {/* Left hemisphere: ABOUT THE DEVELOPER */}
      <div className="max-w-xl self-start text-left">
        <h2 className="text-3xl font-black tracking-wider text-cyan-400 sm:text-4xl md:text-5xl">
          ABOUT THE DEVELOPER
        </h2>
        <p className="mt-3 text-base tracking-wide text-gray-300 sm:text-lg md:text-xl">
          to know more about the developer{' '}
          <a
            href="https://www.linkedin.com/in/matteo-oggioni-2790bb43a"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-cyan-300 underline decoration-cyan-400/60 underline-offset-4 transition hover:text-cyan-200"
          >
            click here
          </a>
        </p>
      </div>

      {/* Center: NEXUS 2R with existing emoji */}
      <div className="my-12 flex items-center justify-center gap-3.5 text-center sm:gap-4">
        <span className="text-4xl leading-none sm:text-5xl md:text-6xl" aria-hidden="true">
          🦾
        </span>
        <span className="text-3xl font-black tracking-widest text-white sm:text-4xl md:text-5xl">
          NEXUS 2R
        </span>
      </div>

      {/* Diagonally opposite side: ABOUT THE PROJECT */}
      <div className="max-w-xl self-end text-right">
        <h2 className="text-3xl font-black tracking-wider text-cyan-400 sm:text-4xl md:text-5xl">
          ABOUT THE PROJECT
        </h2>
        <p className="mt-3 text-base tracking-wide text-gray-300 sm:text-lg md:text-xl">
          to know more about the project{' '}
          <a
            href="https://github.com/matteo2205/nexus-2R"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-cyan-300 underline decoration-cyan-400/60 underline-offset-4 transition hover:text-cyan-200"
          >
            click here
          </a>
        </p>
      </div>
    </div>
  );
}