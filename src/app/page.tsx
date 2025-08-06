
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useForm, type SubmitHandler } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { doc, getDoc, setDoc, serverTimestamp, collection, updateDoc, deleteDoc, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";
import { Loader2, BookUser, LogIn, Bluetooth, BluetoothConnected, BluetoothSearching, MapPin, LocateFixed, Ban, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { getDistance } from "geolib";


// Schemas
const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  studentId: z.string().min(1, "Student ID is required."),
});
type ProfileValues = z.infer<typeof profileSchema>;

const sessionSchema = z.object({
  sessionId: z.string().min(6, "Session ID must be at least 6 characters."),
});
type SessionValues = z.infer<typeof sessionSchema>;

// Types
interface StudentProfile {
  name: string;
  studentId: string;
}

interface SessionData {
  verificationType: "bluetooth" | "location";
  bluetoothDeviceName?: string;
  location?: { latitude: number; longitude: number };
  locationRadius?: number;
  startTime?: Timestamp;
  endTime?: Timestamp;
}

export default function StudentPage() {
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const savedProfile = localStorage.getItem("studentProfile");
      if (savedProfile) {
        setProfile(JSON.parse(savedProfile));
      }
    } catch (error) {
      console.error("Failed to load profile from local storage", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleProfileSave = (savedProfile: StudentProfile) => {
    localStorage.setItem("studentProfile", JSON.stringify(savedProfile));
    setProfile(savedProfile);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md">
          {profile ? (
            <JoinSessionForm profile={profile} />
          ) : (
            <CreateProfileForm onProfileSave={handleProfileSave} />
          )}
        </div>
      </main>
    </div>
  );
}

// Header Component
function Header() {
  return (
    <header className="flex h-16 items-center justify-between border-b bg-card px-4 md:px-6">
      <div className="flex items-center gap-2">
        <BookUser className="h-6 w-6 text-primary" />
        <h1 className="text-xl font-bold text-foreground">AttendoWeb</h1>
      </div>
       <Button asChild variant="outline">
        <Link href="/lecturer/login">
          Lecturer Login
          <LogIn className="ml-2 h-4 w-4" />
        </Link>
      </Button>
    </header>
  );
}

// Create Profile Form
function CreateProfileForm({ onProfileSave }: { onProfileSave: (profile: StudentProfile) => void }) {
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: "", studentId: "" },
  });

  const onSubmit: SubmitHandler<ProfileValues> = (data) => {
    onProfileSave(data);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create Your Profile</CardTitle>
        <CardDescription>
          This will be saved on your device to quickly join sessions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input placeholder="John Doe" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="studentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Student ID</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., 12345678" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90">
              Save Profile
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

// Join Session Form
function JoinSessionForm({ profile }: { profile: StudentProfile }) {
  const { toast } = useToast();
  const form = useForm<SessionValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: { sessionId: "" },
  });

  const { isSubmitting } = form.formState;
  const sessionId = form.watch("sessionId");

  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  
  const verificationType = useMemo(() => sessionData?.verificationType, [sessionData]);

  const resetVerification = useCallback(() => {
    setIsVerified(false);
    // setSessionData(null); // Keep session data to avoid re-fetch
  }, []);

  const handleSessionIdChange = useCallback(async (id: string) => {
    resetVerification();
    if (id.length < 6) { // Basic validation
        setSessionData(null);
        return;
    }
    setIsLoadingSession(true);
    try {
        const sessionRef = doc(db, "sessions", id);
        const sessionSnap = await getDoc(sessionRef);
        if (sessionSnap.exists()) {
            setSessionData(sessionSnap.data() as SessionData);
        } else {
            setSessionData(null);
             toast({
                variant: "destructive",
                title: "Invalid Session",
                description: "This session ID does not exist.",
            });
        }
    } catch (error) {
        console.error("Error fetching session data", error);
        setSessionData(null);
    } finally {
        setIsLoadingSession(false);
    }
  }, [resetVerification, toast]);


  const onSubmit = async (data: SessionValues) => {
    if (!isVerified || !sessionData) {
      toast({
        variant: "destructive",
        title: "Not Verified",
        description: "Please complete the verification step before submitting.",
      });
      return;
    }

    try {
      const attendanceRef = doc(collection(db, `sessions/${data.sessionId}/attendees`), profile.studentId);
      await setDoc(attendanceRef, {
        ...profile,
        timestamp: serverTimestamp(),
        status: "present", // Initial status
      });
      
      toast({
        title: "Attendance Submitted!",
        description: `Welcome, ${profile.name}. Your attendance has been recorded.`,
      });
      
      // If location based, start monitoring
      if(sessionData.verificationType === 'location') {
        toast({ title: "Monitoring Started", description: "Please remain in the class location until the session ends." });
      }

      // Don't reset the whole form, just the session ID field,
      // and keep the verification active for location tracking.
      // form.reset(); 
      // resetVerification(); // this is handled by the location verifier effect now

    } catch (error) {
      console.error("Error submitting attendance:", error);
      toast({
        variant: "destructive",
        title: "Submission Failed",
        description: "An error occurred while submitting your attendance.",
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Join a Session</CardTitle>
        <CardDescription>
          Welcome back, <span className="font-semibold">{profile.name}</span>! Enter the session ID to get started.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="sessionId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Session ID</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter session ID" {...field} onChange={(e) => {
                      field.onChange(e);
                      handleSessionIdChange(e.target.value);
                    }} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {isLoadingSession && <div className="flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>}

            {sessionData && verificationType === 'bluetooth' && (
                <BluetoothVerifier 
                    sessionId={sessionId} 
                    sessionData={sessionData}
                    onVerified={() => setIsVerified(true)}
                    isVerified={isVerified}
                />
            )}

            {sessionData && verificationType === 'location' && (
                <LocationVerifier
                    sessionId={sessionId}
                    sessionData={sessionData}
                    profile={profile}
                    onVerified={() => setIsVerified(true)}
                    isVerified={isVerified}
                />
            )}
            
            <Button type="submit" disabled={isSubmitting || !isVerified || !sessionData} className="w-full">
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Attendance
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

function BluetoothVerifier({ sessionId, sessionData, onVerified, isVerified }: { sessionId: string, sessionData: SessionData, onVerified: () => void, isVerified: boolean }) {
    const [isVerifying, setIsVerifying] = useState(false);
    const { toast } = useToast();

    const handleBluetoothVerify = async () => {
        if (!("bluetooth" in navigator)) {
          toast({ variant: "destructive", title: "Bluetooth Not Supported", description: "Your browser does not support the Web Bluetooth API." });
          return;
        }
    
        setIsVerifying(true);
    
        try {
          if (!sessionData.bluetoothDeviceName) {
            toast({ variant: "destructive", title: "Verification Not Ready", description: "The lecturer has not set a verification device for this session yet." });
            setIsVerifying(false);
            return;
          }
    
          const lecturerDeviceName = sessionData.bluetoothDeviceName;
          toast({ title: "Scanning...", description: `Please find and select '${lecturerDeviceName}' from the list of available devices.` });
          
          const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true });
    
          if (!device.name) {
            toast({ variant: "destructive", title: "Device Name Unknown", description: "The selected device does not have a public name. Please try another." });
            setIsVerifying(false);
            return;
          }
          
          if (device.name === lecturerDeviceName) {
            toast({ title: "Verified!", description: "You are in range. You can now submit your attendance." });
            onVerified();
          } else {
            toast({ variant: "destructive", title: "Verification Failed", description: `Found '${device.name}', but expected '${lecturerDeviceName}'.` });
          }
        } catch (error: any) {
          console.error("Bluetooth verification failed:", error);
          if (error.name === 'NotFoundError') {
             toast({ variant: "destructive", title: "Scan Cancelled", description: "You did not select a device from the list." });
          } else {
            toast({ variant: "destructive", title: "Verification Error", description: "Could not verify. Please ensure Bluetooth is on and you have granted permissions." });
          }
        } finally {
          setIsVerifying(false);
        }
      };

    return (
        <Button type="button" variant="outline" onClick={handleBluetoothVerify} disabled={isVerifying || isVerified} className="w-full">
            {isVerifying ? <BluetoothSearching className="mr-2 h-4 w-4 animate-pulse" /> : isVerified ? <BluetoothConnected className="mr-2 h-4 w-4 text-green-500" /> : <Bluetooth className="mr-2 h-4 w-4" />}
            {isVerified ? "Verified" : "Verify with Bluetooth"}
        </Button>
    )
}

function LocationVerifier({ sessionId, sessionData, profile, onVerified, isVerified }: { sessionId: string, sessionData: SessionData, profile: StudentProfile, onVerified: () => void, isVerified: boolean }) {
    const [isVerifying, setIsVerifying] = useState(false);
    const { toast } = useToast();
    const [locationWatchId, setLocationWatchId] = useState<number | null>(null);

    const revokeAttendance = useCallback(async () => {
        try {
            const attendanceRef = doc(db, `sessions/${sessionId}/attendees`, profile.studentId);
            await updateDoc(attendanceRef, { status: "revoked", statusReason: "Left class area" });
            toast({ variant: "destructive", title: "Attendance Revoked", description: "You left the class area before the session ended." });
        } catch (error) {
            console.error("Error revoking attendance", error);
        }
    }, [sessionId, profile.studentId, toast]);

    const stopLocationWatch = useCallback(() => {
        if (locationWatchId !== null) {
            navigator.geolocation.clearWatch(locationWatchId);
            setLocationWatchId(null);
        }
    }, [locationWatchId]);

    const handleLocationVerify = () => {
        if (!("geolocation" in navigator)) {
            toast({ variant: "destructive", title: "Location Not Supported", description: "Your browser does not support Geolocation." });
            return;
        }

        if (!sessionData.location || !sessionData.startTime || !sessionData.endTime) {
            toast({ variant: "destructive", title: "Session Not Ready", description: "The lecturer has not configured the location or time for this session." });
            return;
        }

        const now = new Date();
        const startTime = sessionData.startTime.toDate();
        const endTime = sessionData.endTime.toDate();

        if (now < startTime) {
             toast({ variant: "destructive", title: "Session Not Started", description: `This session starts at ${startTime.toLocaleTimeString()}.` });
             return;
        }

        if (now > endTime) {
            toast({ variant: "destructive", title: "Session Has Ended", description: "You can no longer join this session." });
            return;
        }


        setIsVerifying(true);
        toast({ title: "Checking Location...", description: "Please wait while we verify your position." });
        
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const studentLocation = {
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude,
                };
                
                const distance = getDistance(studentLocation, sessionData.location!);
                
                if (distance <= (sessionData.locationRadius || 50)) {
                    toast({ title: "Verified!", description: "You are in the class location. You can now submit." });
                    onVerified();
                } else {
                    toast({ variant: "destructive", title: "Verification Failed", description: `You are ${distance} meters away. You must be within ${sessionData.locationRadius || 50} meters of the class.` });
                }
                setIsVerifying(false);
            },
            (error) => {
                console.error("Geolocation error:", error);
                toast({ variant: "destructive", title: "Location Error", description: "Could not get your location. Please ensure you have granted permissions." });
                setIsVerifying(false);
            },
            { enableHighAccuracy: true }
        );
    };

    // Effect to monitor location after submission
    useEffect(() => {
        // Only start watching if verification is complete and session times are set.
        if (isVerified && sessionData?.location && sessionData?.endTime) {
            const watchId = navigator.geolocation.watchPosition(
                (position) => {
                    const studentLocation = { latitude: position.coords.latitude, longitude: position.coords.longitude };
                    const distance = getDistance(studentLocation, sessionData.location!);
                    const now = new Date();
                    const endTime = sessionData.endTime!.toDate();

                    if (now > endTime) {
                        toast({ title: "Session Ended", description: "You can now leave the area." });
                        stopLocationWatch();
                        return;
                    }

                    if (distance > (sessionData.locationRadius || 50)) {
                        revokeAttendance();
                        stopLocationWatch();
                    }
                },
                (error) => {
                    console.error("Location tracking error:", error);
                    toast({ variant: "destructive", title: "Location Tracking Failed", description: "Lost your location. Attendance may be revoked." });
                    revokeAttendance();
                    stopLocationWatch();
                },
                { enableHighAccuracy: true }
            );
            setLocationWatchId(watchId);
        }

        // Cleanup on unmount or if verification status changes
        return () => {
            stopLocationWatch();
        };
    }, [isVerified, sessionData, revokeAttendance, stopLocationWatch, toast]);


    if(isVerified && sessionData?.endTime) {
        return (
            <div className="flex items-center gap-2 text-sm text-green-600 p-3 rounded-md bg-green-50 border border-green-200">
                <LocateFixed className="h-5 w-5 animate-pulse" />
                <span>Verified! Monitoring location until {sessionData.endTime.toDate().toLocaleTimeString()}.</span>
            </div>
        )
    }


    return (
        <Button type="button" variant="outline" onClick={handleLocationVerify} disabled={isVerifying || isVerified} className="w-full">
            {isVerifying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : isVerified ? <CheckCircle2 className="mr-2 h-4 w-4 text-green-500" /> : <MapPin className="mr-2 h-4 w-4" />}
            {isVerified ? "Verified" : "Verify with Location"}
        </Button>
    )
}

    