'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { HeroAmbientCanvas } from '../../components/landing/HeroAmbientCanvas';
import { GuestGuard } from '../../components/layout/GuestGuard';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { apiRequest } from '../../lib/api';
import { triggerConfetti } from '../../lib/confetti';
import { useAuthStore } from '../../stores/authStore';

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(50),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const onSubmit = async (data: RegisterFormData) => {
    try {
      const res = await apiRequest<{ user: any }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setUser(res.user);
      triggerConfetti();
      toast.success(`Account created. Welcome, ${res.user.name}.`);
      router.push('/dashboard');
    } catch (err: any) {
      toast.error(err.message || 'Registration failed');
    }
  };

  return (
    <GuestGuard>
      <div className="relative min-h-screen bg-canvas text-foreground flex flex-col transition-colors duration-150 overflow-x-clip">
        {/* Full-screen ambient background animation from hero section */}
        <div className="fixed inset-0 z-0 pointer-events-none">
          <HeroAmbientCanvas active={isSubmitting} />
        </div>

        {/* Transparent top bar */}
        <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-foreground-secondary hover:text-foreground transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
          <ThemeToggle className="bg-transparent border-border/80 hover:bg-surface" />
        </header>

        {/* Centered ruled console form */}
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-16 pt-4">
          <div className="w-full max-w-[420px] space-y-6">
            <Link href="/" className="inline-flex items-center gap-2.5 select-none">
              <img
                src="/studyflow.png"
                alt="StudyFlow logo"
                className="w-9 h-9 object-contain shrink-0"
              />
              <span className="font-medium text-lg tracking-[-0.025em] text-foreground leading-none">
                StudyFlow
              </span>
            </Link>

            <div className="bg-surface border border-border-strong rounded-[10px] overflow-hidden">
              <div className="p-6 sm:p-8 space-y-6">
                <div className="space-y-1.5">
                  <h1 className="text-[1.75rem] font-medium tracking-[-0.025em] leading-[1.12] text-foreground">
                    Create account
                  </h1>
                  <p className="text-sm text-foreground-secondary leading-[1.5]">
                    Join shared study rooms and track focus time without clock drift.
                  </p>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <Input
                    label="Full name"
                    type="text"
                    autoComplete="name"
                    placeholder="Asraful Islam"
                    {...register('name')}
                    error={errors.name?.message}
                  />

                  <Input
                    label="Email address"
                    type="email"
                    autoComplete="email"
                    placeholder="you@university.edu"
                    {...register('email')}
                    error={errors.email?.message}
                  />

                  <Input
                    label="Password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    {...register('password')}
                    error={errors.password?.message}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="w-full h-10 mt-2"
                    isLoading={isSubmitting}
                  >
                    Create account
                  </Button>
                </form>
              </div>

              <div className="px-6 sm:px-8 py-4 bg-surface-subtle border-t border-border text-sm text-foreground-muted">
                Already have an account?{' '}
                <Link
                  href="/login"
                  className="text-foreground hover:text-accent font-medium underline underline-offset-4 decoration-border-strong hover:decoration-accent transition-colors duration-150"
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>
    </GuestGuard>
  );
}
