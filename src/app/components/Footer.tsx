import Logo from "./Logo";

export default function Footer() {
  return (
    <footer className="px-5 py-4 sm:px-10 lg:px-16">
      <div className="mx-auto flex max-w-6xl items-center justify-between py-2">
        <Logo />
        <div className="text-[11px] text-text-muted">
          © {new Date().getFullYear()} CareerOS
        </div>
      </div>
    </footer>
  );
}
