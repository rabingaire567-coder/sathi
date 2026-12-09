import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, Home, Search } from 'lucide-react';
import { Button, Logo } from '../components/ui';

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-4 text-center">
      <Logo className="text-[2.4rem]" />
      <p className="mt-6 font-display text-[4rem] font-extrabold leading-none text-white/85">404</p>
      <h1 className="mt-2 font-display text-[1.3rem] font-extrabold text-white">This page wandered off</h1>
      <p className="mx-auto mt-1 max-w-sm text-[0.8rem] leading-relaxed text-white/75">
        The link may be broken, or the page may have been removed. Let us get you back to something good.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link to="/" className="btn btn-primary">
          <Home size={15} /> Back home
        </Link>
        <Link to="/explore" className="btn btn-soft">
          <Compass size={15} /> Explore
        </Link>
        <Button variant="white" onClick={() => navigate(-1)}>
          <ArrowLeft size={15} /> Go back
        </Button>
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-[0.66rem] text-white/60">
        <Search size={12} /> Try searching for people, posts, jobs or groups.
      </p>
    </div>
  );
}
