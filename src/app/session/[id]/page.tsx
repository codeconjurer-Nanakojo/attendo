"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/app/providers";
import { db } from "@/lib/firebase";
import { collection, doc, onSnapshot, query, orderBy, updateDoc } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Users, ClipboardCopy, RadioTower, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";
import Link from "next/link";

interface Attendee {
  id: string;
  name: string;
  studentId: string;
  timestamp: { seconds: number; nanoseconds: number } | null;
}

interface SessionData {
    bluetoothDeviceName: string | null;
}

export default function SessionPage() {
  const { id } = useParams();
  const sessionId = id as string;
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSettingDevice, setIsSettingDevice] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
        router.push("/lecturer/login");
        return;
    }
    if (!sessionId) return;
    
    // Subscribe to session data
    const sessionRef = doc(db, "sessions", sessionId);
    const unsubSession = onSnapshot(sessionRef, (doc) => {
        if (doc.exists()) {
            setSessionData(doc.data() as SessionData);
        } else {
            toast({ variant: "destructive", title: "Error", description: "Session not found." });
            router.push("/lecturer");
        }
        setIsLoading(false);
    });

    // Subscribe to attendees
    const attendeesQuery = query(
      collection(sessionRef, "attendees"),
      orderBy("timestamp", "desc")
    );
    const unsubAttendees = onSnapshot(attendeesQuery, 
      (snapshot) => {
        const attendeesData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as Attendee[];
        setAttendees(attendeesData);
      }, 
      (error) => {
        console.error("Error fetching attendees:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Could not fetch attendance data.",
        });
      }
    );

    return () => {
        unsubSession();
        unsubAttendees();
    };
  }, [user, sessionId, router, toast, authLoading]);

  const copySessionId = () => {
    navigator.clipboard.writeText(sessionId);
    toast({ title: "Copied!", description: "Session ID copied to clipboard." });
  };
  
  const setVerificationDevice = async () => {
     if (!("bluetooth" in navigator)) {
      toast({
        variant: "destructive",
        title: "Bluetooth Not Supported",
        description: "Your browser does not support the Web Bluetooth API.",
      });
      return;
    }
    setIsSettingDevice(true);
    try {
        toast({ title: "Select your device", description: "Choose a device to act as the attendance beacon. It must have a public name." });
        
        const device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true
        });

        if (!device.name) {
            toast({ 
              variant: "destructive", 
              title: "Device Has No Name", 
              description: "The selected device does not have a public name, so students won't be able to identify it. Please choose another device (e.g., a wireless headset or mouse)." 
            });
            setIsSettingDevice(false);
            return;
        }

        const sessionRef = doc(db, "sessions", sessionId);
        await updateDoc(sessionRef, {
            bluetoothDeviceName: device.name,
        });
        toast({ title: "Device Set!", description: `Set '${device.name}' as the verification device.` });

    } catch(error: any) {
        console.error("Failed to set bluetooth device", error);
        if (error.name === 'NotFoundError') {
             toast({ variant: "destructive", title: "Operation Cancelled", description: "You did not select a device." });
        } else {
            toast({ variant: "destructive", title: "Error", description: "Could not set up Bluetooth device. Please ensure it's on and discoverable." });
        }
    } finally {
        setIsSettingDevice(false);
    }
  }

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
          <Link href="/lecturer">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="mx-auto">
          <h1 className="text-xl font-bold text-foreground">Session Details</h1>
        </div>
        <div className="w-10"></div>
      </header>

      <main className="p-4 md:p-8">
        <div className="mx-auto max-w-4xl">
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>Session is Live</CardTitle>
              <CardDescription>Share the Session ID with your students, then set up Bluetooth verification.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-md bg-background p-4 border">
                <span className="font-mono text-lg md:text-2xl text-primary">{sessionId}</span>
                <Button variant="ghost" size="icon" onClick={copySessionId}>
                  <ClipboardCopy className="h-6 w-6" />
                </Button>
              </div>
               {sessionData?.bluetoothDeviceName ? (
                <div className="flex items-center gap-2 text-sm text-green-600 p-3 rounded-md bg-green-50 border border-green-200">
                    <CheckCircle2 className="h-5 w-5" />
                    <span>Verification device set: <span className="font-semibold">{sessionData.bluetoothDeviceName}</span></span>
                </div>
               ) : (
                <Button onClick={setVerificationDevice} disabled={isSettingDevice} className="w-full">
                    {isSettingDevice ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <RadioTower className="mr-2 h-4 w-4" />}
                    Set Bluetooth Verification Device
                </Button>
               )}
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
