"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useForm, type SubmitHandler } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { doc, getDoc, setDoc, serverTimestamp, collection } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";
import { Loader2, BookUser, LogIn, Bluetooth, BluetoothConnected, BluetoothSearching } from "lucide-react";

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
        <a href="/lecturer/login">
          Lecturer Login
          <LogIn className="ml-2 h-4 w-4" />
        </a>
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

  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);

  const handleBluetoothVerify = async () => {
    if (!("bluetooth" in navigator)) {
      toast({
        variant: "destructive",
        title: "Bluetooth Not Supported",
        description: "Your browser does not support the Web Bluetooth API.",
      });
      return;
    }
    setIsVerifying(true);
    try {
      // In a real app, the service UUID would be a standard one,
      // and the lecturer's device would act as a BLE peripheral.
      // Since web apps can only be a central, we scan for a common device
      // like a heart rate monitor to simulate finding the lecturer's "beacon".
      await navigator.bluetooth.requestDevice({
        filters: [{ services: ["heart_rate"] }],
        optionalServices: [],
      });
      toast({
        title: "Verified!",
        description: "You are in range. You can now submit your attendance.",
      });
      setIsVerified(true);
    } catch (error) {
      console.error("Bluetooth verification failed:", error);
      toast({
        variant: "destructive",
        title: "Verification Failed",
        description: "Could not find the lecturer's device. Please try again.",
      });
      setIsVerified(false);
    } finally {
      setIsVerifying(false);
    }
  };


  const onSubmit: SubmitHandler<SessionValues> = async (data) => {
    if (!isVerified) {
      toast({
        variant: "destructive",
        title: "Not Verified",
        description: "Please verify your location using Bluetooth before submitting.",
      });
      return;
    }

    try {
      const sessionRef = doc(db, "sessions", data.sessionId);
      const sessionSnap = await getDoc(sessionRef);

      if (!sessionSnap.exists()) {
        toast({
          variant: "destructive",
          title: "Invalid Session ID",
          description: "The session ID you entered does not exist. Please check and try again.",
        });
        return;
      }

      const attendanceRef = doc(collection(sessionRef, "attendees"), profile.studentId);
      await setDoc(attendanceRef, {
        ...profile,
        timestamp: serverTimestamp(),
      });
      
      toast({
        title: "Attendance Submitted!",
        description: `Welcome, ${profile.name}. Your attendance has been recorded.`,
      });
      form.reset();
      setIsVerified(false);

    } catch (error) {
      console.error("Error submitting attendance:", error);
      toast({
        variant: "destructive",
        title: "Submission Failed",
        description: "An error occurred while submitting your attendance. Please try again.",
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Join a Session</CardTitle>
        <CardDescription>
          Welcome back, <span className="font-semibold">{profile.name}</span>! Enter the session ID provided by your lecturer.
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
                    <Input placeholder="Enter session ID" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleBluetoothVerify}
              disabled={isVerifying}
              className="w-full"
            >
              {isVerifying ? (
                <BluetoothSearching className="mr-2 h-4 w-4 animate-pulse" />
              ) : isVerified ? (
                <BluetoothConnected className="mr-2 h-4 w-4 text-green-500" />
              ) : (
                <Bluetooth className="mr-2 h-4 w-4" />
              )}
              {isVerified ? "Verified" : "Verify with Bluetooth"}
            </Button>
            <Button type="submit" disabled={isSubmitting || !isVerified} className="w-full">
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Attendance
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
