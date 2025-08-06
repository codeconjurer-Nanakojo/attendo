"use client";

import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useState, useLayoutEffect } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { usePathname, useRouter } from 'next/navigation';

type AuthContextType = {
  user: User | null;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType>({ user: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useLayoutEffect(() => {
    if (loading) return;

    const isLecturerArea = pathname.startsWith('/lecturer') || pathname.startsWith('/session');
    const isPublicLecturerPage = pathname === '/lecturer/login' || pathname === '/lecturer/signup';

    // If in a protected lecturer area, not logged in, and not on a public page, redirect to login
    if (isLecturerArea && !user && !isPublicLecturerPage) {
      router.push('/lecturer/login');
    }
    // If on a public lecturer page but already logged in, redirect to dashboard
    if (isPublicLecturerPage && user) {
      router.push('/lecturer');
    }
  }, [user, loading, pathname, router]);


  return (
    <AuthContext.Provider value={{ user, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export function Providers({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
