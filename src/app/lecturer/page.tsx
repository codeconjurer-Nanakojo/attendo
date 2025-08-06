"use client";

import { useAuth } from "@/app/providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db, auth, signOut } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";
import { collection, addDoc, serverTimestamp, query, where, getDocs, orderBy } from "firebase/firestore";
import { PlusCircle, Loader2, LogOut, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import Link from "next/link";


interface Session {
  id: string;
  createdAt: { seconds: number; nanoseconds: number } | null;
  attendeeCount: number;
}

function Header() {
  const router = useRouter();
  const { toast } = useToast();
  
  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast({ title: "Logged Out", description: "You have been successfully logged out." });
      router.push('/lecturer/login');
    } catch (error) {
      toast({ variant: "destructive", title: "Logout Failed", description: "An error occurred." });
    }
  };

  return (
    <header className="flex h-16 items-center justify-between border-b bg-card px-4 md:px-6">
      <h1 className="text-xl font-bold text-foreground">Lecturer Dashboard</h1>
      <Button variant="outline" onClick={handleLogout}>
        <LogOut className="mr-2 h-4 w-4" />
        Logout
      </Button>
    </header>
  );
}

export default function LecturerDashboard() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [isCreating, setIsCreating] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);

  const fetchSessions = useCallback(async () => {
    if (!user) return;
    setIsLoadingSessions(true);
    try {
      const q = query(
        collection(db, "sessions"),
        where("lecturerId", "==", user.uid),
        orderBy("createdAt", "desc")
      );
      const querySnapshot = await getDocs(q);
      
      const fetchedSessions = await Promise.all(
        querySnapshot.docs.map(async (doc) => {
          const attendeesSnapshot = await getDocs(collection(db, `sessions/${doc.id}/attendees`));
          return {
            id: doc.id,
            ...doc.data(),
            attendeeCount: attendeesSnapshot.size,
          };
        })
      );
      setSessions(fetchedSessions as Session[]);
    } catch (error) {
      console.error("Error fetching sessions:", error);
      toast({ variant: "destructive", title: "Error", description: "Could not fetch your sessions." });
    } finally {
      setIsLoadingSessions(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (user) {
      fetchSessions();
    }
  }, [user, fetchSessions]);
  
  const createSession = async () => {
    if (!user) {
      toast({
        variant: "destructive",
        title: "Not Logged In",
        description: "You must be logged in to create a session.",
      });
      return;
    }
    setIsCreating(true);
    try {
      const docRef = await addDoc(collection(db, "sessions"), {
        lecturerId: user.uid,
        createdAt: serverTimestamp(),
        bluetoothDeviceName: null, // Initialize bluetooth device name
      });
      toast({ title: "Session Created!", description: `Redirecting to session page...` });
      router.push(`/session/${docRef.id}`);
    } catch (error) {
      console.error("Error creating session:", error);
      toast({
        variant: "destructive",
        title: "Creation Failed",
        description: "Could not create a new session. Please try again.",
      });
    } finally {
      setIsCreating(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="p-4 md:p-8">
        <div className="mx-auto max-w-4xl">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Your Sessions</h2>
              <p className="text-muted-foreground">View your past sessions or create a new one.</p>
            </div>
            <Button onClick={createSession} disabled={isCreating}>
              {isCreating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <PlusCircle className="mr-2 h-4 w-4" />
              )}
              Create New Session
            </Button>
          </div>
          
          <div className="mt-8">
            {isLoadingSessions ? (
              <div className="text-center">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" />
                <p className="mt-2 text-muted-foreground">Loading sessions...</p>
              </div>
            ) : sessions.length > 0 ? (
              <div className="space-y-4">
                {sessions.map((session) => (
                  <Card key={session.id}>
                    <CardContent className="flex items-center justify-between p-6">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          Session ID: <span className="font-mono text-primary">{session.id}</span>
                        </p>
                        {session.createdAt ? (
                          <p className="text-sm text-muted-foreground">
                            Created on {format(new Date(session.createdAt.seconds * 1000), "PPP")}
                          </p>
                        ) : (
                           <p className="text-sm text-muted-foreground">Creating...</p>
                        )}
                        <p className="text-sm text-muted-foreground">
                          {session.attendeeCount} attendee(s)
                        </p>
                      </div>
                      <Button asChild variant="ghost" size="icon">
                        <Link href={`/session/${session.id}`}>
                          <ArrowRight className="h-5 w-5" />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center rounded-lg border-2 border-dashed border-border p-12">
                <h3 className="text-xl font-medium">No sessions yet</h3>
                <p className="mt-2 text-muted-foreground">Create your first session to get started.</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
