"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/app/providers";
import { db } from "@/lib/firebase";
import { collection, doc, onSnapshot, query, orderBy } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Users, ClipboardCopy } from "lucide-react";
import { format } from "date-fns";

interface Attendee {
  id: string;
  name: string;
  studentId: string;
  timestamp: { seconds: number; nanoseconds: number } | null;
}

export default function SessionPage() {
  const { id: sessionId } = useParams();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user || !sessionId) return;
    
    const sessionRef = doc(db, "sessions", sessionId as string);
    const attendeesQuery = query(
      collection(sessionRef, "attendees"),
      orderBy("timestamp", "desc")
    );

    const unsubscribe = onSnapshot(attendeesQuery, 
      (snapshot) => {
        const attendeesData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as Attendee[];
        setAttendees(attendeesData);
        setIsLoading(false);
      }, 
      (error) => {
        console.error("Error fetching attendees:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Could not fetch attendance data. You may not have access to this session.",
        });
        router.push("/lecturer");
      }
    );

    return () => unsubscribe();
  }, [user, sessionId, router, toast]);

  const copySessionId = () => {
    if (typeof sessionId === 'string') {
        navigator.clipboard.writeText(sessionId);
        toast({ title: "Copied!", description: "Session ID copied to clipboard." });
    }
  };
  
  if (authLoading || isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="flex h-16 items-center border-b bg-card px-4 md:px-6">
        <Button variant="outline" size="icon" asChild>
          <a href="/lecturer">
            <ArrowLeft className="h-4 w-4" />
          </a>
        </Button>
        <div className="mx-auto">
          <h1 className="text-xl font-bold text-foreground">Session Details</h1>
        </div>
        <div className="w-10"></div>
      </header>

      <main className="p-4 md:p-8">
        <div className="mx-auto max-w-4xl">
          <Card className="mb-8 bg-accent/20 border-accent">
            <CardHeader>
              <CardTitle>Session is Live</CardTitle>
              <CardDescription>Share this ID with your students to join.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between rounded-md bg-background p-4">
                <span className="font-mono text-lg md:text-2xl text-primary">{sessionId}</span>
                <Button variant="ghost" size="icon" onClick={copySessionId}>
                  <ClipboardCopy className="h-6 w-6" />
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Users className="mr-2 h-5 w-5" />
                Attendance Log ({attendees.length})
              </CardTitle>
              <CardDescription>
                This list updates in real-time as students join.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student Name</TableHead>
                      <TableHead>Student ID</TableHead>
                      <TableHead className="text-right">Time Submitted</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendees.length > 0 ? (
                      attendees.map((attendee) => (
                        <TableRow key={attendee.id}>
                          <TableCell className="font-medium">{attendee.name}</TableCell>
                          <TableCell>{attendee.studentId}</TableCell>
                          <TableCell className="text-right">
                            {attendee.timestamp ? format(new Date(attendee.timestamp.seconds * 1000), 'p') : '...'}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={3} className="h-24 text-center">
                          No students have joined yet.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
