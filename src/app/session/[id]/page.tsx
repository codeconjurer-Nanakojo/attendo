
"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/app/providers";
import { db } from "@/lib/firebase";
import { collection, doc, onSnapshot, query, orderBy, updateDoc, Timestamp } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Users, ClipboardCopy, RadioTower, CheckCircle2, MapPin, Clock, Calendar as CalendarIcon, Ban } from "lucide-react";
import { format } from "date-fns";
import Link from "next/link";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface Attendee {
  id: string;
  name: string;
  studentId: string;
  timestamp: { seconds: number; nanoseconds: number } | null;
  status: "present" | "revoked";
  statusReason?: string;
}

interface SessionData {
    lecturerId: string;
    verificationType: "bluetooth" | "location";
    bluetoothDeviceName: string | null;
    location: { latitude: number; longitude: number } | null;
    locationRadius: number;
    startTime: Timestamp | null;
    endTime: Timestamp | null;
}

export default function SessionPage() {
  const { id } = useParams();
  const sessionId = id as string;
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
        router.push("/lecturer/login");
        return;
    }
    if (!sessionId) return;
    
    const sessionRef = doc(db, "sessions", sessionId);
    const unsubSession = onSnapshot(sessionRef, (doc) => {
        if (doc.exists()) {
            const data = doc.data() as SessionData;
            // Prevent unauthorized access
            if (data.lecturerId !== user.uid) {
                router.push("/lecturer");
                return;
            }
            setSessionData(data);
        } else {
            router.push("/lecturer");
        }
        setIsLoading(false);
    });

    const attendeesQuery = query(collection(sessionRef, "attendees"), orderBy("timestamp", "desc"));
    const unsubAttendees = onSnapshot(attendeesQuery, (snapshot) => {
        const attendeesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Attendee[];
        setAttendees(attendeesData);
    });

    return () => {
        unsubSession();
        unsubAttendees();
    };
  }, [user, sessionId, router, authLoading]);

  if (authLoading || isLoading) {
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
          <SessionControlPanel sessionId={sessionId} sessionData={sessionData} />
          <AttendanceLog attendees={attendees} />
        </div>
      </main>
    </div>
  );
}

function Header() {
    return (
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
    );
}

function SessionControlPanel({ sessionId, sessionData }: { sessionId: string; sessionData: SessionData | null }) {
    const { toast } = useToast();

    const copySessionId = () => {
        navigator.clipboard.writeText(sessionId);
        toast({ title: "Copied!", description: "Session ID copied to clipboard." });
    };

    return (
        <Card className="mb-8">
            <CardHeader>
                <CardTitle>Session is Live</CardTitle>
                <CardDescription>Share the Session ID with students and configure the verification method.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex items-center justify-between rounded-md bg-background p-4 border">
                    <span className="font-mono text-lg md:text-2xl text-primary">{sessionId}</span>
                    <Button variant="ghost" size="icon" onClick={copySessionId}>
                        <ClipboardCopy className="h-6 w-6" />
                    </Button>
                </div>

                {sessionData?.verificationType === 'bluetooth' && (
                    <BluetoothControlPanel sessionId={sessionId} sessionData={sessionData} />
                )}

                {sessionData?.verificationType === 'location' && (
                    <LocationControlPanel sessionId={sessionId} sessionData={sessionData} />
                )}
            </CardContent>
        </Card>
    );
}

function BluetoothControlPanel({ sessionId, sessionData }: { sessionId: string; sessionData: SessionData }) {
    const [isSettingDevice, setIsSettingDevice] = useState(false);
    const { toast } = useToast();

    const setVerificationDevice = async () => {
        if (!("bluetooth" in navigator)) {
         toast({ variant: "destructive", title: "Bluetooth Not Supported", description: "Your browser does not support the Web Bluetooth API." });
         return;
       }
       setIsSettingDevice(true);
       try {
           toast({ title: "Select your device", description: "Choose a device to act as the attendance beacon. It must have a public name (e.g., a wireless headset or mouse)." });
           
           const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true });
   
           if (!device.name) {
               toast({ variant: "destructive", title: "Device Has No Name", description: "The selected device does not have a public name. Please choose another." });
               setIsSettingDevice(false);
               return;
           }
   
           const sessionRef = doc(db, "sessions", sessionId);
           await updateDoc(sessionRef, { bluetoothDeviceName: device.name });
           toast({ title: "Device Set!", description: `Set '${device.name}' as the verification device.` });
   
       } catch(error: any) {
           console.error("Failed to set bluetooth device", error);
           if (error.name === 'NotFoundError') {
                toast({ variant: "destructive", title: "Operation Cancelled", description: "You did not select a device." });
           } else {
               toast({ variant: "destructive", title: "Error", description: "Could not set up Bluetooth device." });
           }
       } finally {
           setIsSettingDevice(false);
       }
     }

    return (
        <>
        {sessionData.bluetoothDeviceName ? (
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
        </>
    );
}


function LocationControlPanel({ sessionId, sessionData }: { sessionId: string; sessionData: SessionData }) {
    const [isSettingLocation, setIsSettingLocation] = useState(false);
    const [startTime, setStartTime] = useState<Date | undefined>(sessionData.startTime?.toDate());
    const [endTime, setEndTime] = useState<Date | undefined>(sessionData.endTime?.toDate());
    const { toast } = useToast();

    const handleSetTime = async (type: 'start' | 'end', date: Date | undefined) => {
        if (!date) return;
        const sessionRef = doc(db, "sessions", sessionId);
        const field = type === 'start' ? 'startTime' : 'endTime';
        try {
            await updateDoc(sessionRef, { [field]: Timestamp.fromDate(date) });
            if(type === 'start') setStartTime(date);
            else setEndTime(date);
            toast({ title: `${type === 'start' ? 'Start' : 'End'} time updated!` });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to update time.' });
        }
    }

    const setClassLocation = () => {
        if (!("geolocation" in navigator)) {
            toast({ variant: "destructive", title: "Location Not Supported", description: "Geolocation is not available in your browser." });
            return;
        }
        setIsSettingLocation(true);
        toast({ title: "Getting Location...", description: "Please wait." });
        navigator.geolocation.getCurrentPosition(async (position) => {
            const newLocation = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
            };
            try {
                const sessionRef = doc(db, "sessions", sessionId);
                await updateDoc(sessionRef, { location: newLocation });
                toast({ title: "Location Set!", description: "Your current location has been set as the class location." });
            } catch (error) {
                toast({ variant: "destructive", title: "Error", description: "Failed to save location." });
            } finally {
                setIsSettingLocation(false);
            }
        }, (error) => {
            toast({ variant: "destructive", title: "Location Error", description: "Could not retrieve your location. Please grant permission and try again." });
            setIsSettingLocation(false);
        }, { enableHighAccuracy: true });
    };

    return (
        <div className="space-y-4">
            {sessionData.location ? (
                <div className="flex items-center gap-2 text-sm text-green-600 p-3 rounded-md bg-green-50 border border-green-200">
                    <CheckCircle2 className="h-5 w-5" />
                    <span>Class location is set.</span>
                </div>
            ) : (
                <Button onClick={setClassLocation} disabled={isSettingLocation} className="w-full">
                    {isSettingLocation ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MapPin className="mr-2 h-4 w-4" />}
                    Set Current Location for Class
                </Button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className="text-sm font-medium mb-1 block">Start Time</label>
                    <DateTimePicker date={startTime} setDate={(d) => handleSetTime('start', d)} />
                </div>
                <div>
                     <label className="text-sm font-medium mb-1 block">End Time</label>
                    <DateTimePicker date={endTime} setDate={(d) => handleSetTime('end', d)} />
                </div>
            </div>
        </div>
    );
}

function DateTimePicker({ date, setDate } : { date: Date | undefined, setDate: (date: Date | undefined) => void}) {
    const [time, setTime] = useState(date ? format(date, "HH:mm") : "00:00");
    
    const handleDateSelect = (selectedDate: Date | undefined) => {
        if(!selectedDate) {
            setDate(undefined);
            return;
        }
        const [hours, minutes] = time.split(':').map(Number);
        selectedDate.setHours(hours);
        selectedDate.setMinutes(minutes);
        setDate(selectedDate);
    }

    const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setTime(e.target.value);
        if(!date) return;
        const [hours, minutes] = e.target.value.split(':').map(Number);
        const newDate = new Date(date);
        newDate.setHours(hours);
        newDate.setMinutes(minutes);
        setDate(newDate);
    }
    
    return (
        <div className="flex gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant={"outline"}
                  className={cn(
                    "w-[200px] justify-start text-left font-normal",
                    !date && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, "PPP") : <span>Pick a date</span>}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={handleDateSelect}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
            <Input type="time" value={time} onChange={handleTimeChange} className="w-[120px]" />
        </div>
    )
}

function AttendanceLog({ attendees }: { attendees: Attendee[] }) {
    return (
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
                  <TableHead>Time Submitted</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attendees.length > 0 ? (
                  attendees.map((attendee) => (
                    <TableRow key={attendee.id}>
                      <TableCell className="font-medium">{attendee.name}</TableCell>
                      <TableCell>{attendee.studentId}</TableCell>
                      <TableCell>
                        {attendee.timestamp ? format(new Date(attendee.timestamp.seconds * 1000), 'p') : '...'}
                      </TableCell>
                      <TableCell className="text-right">
                        {attendee.status === 'revoked' ? (
                            <Badge variant="destructive" className="flex items-center gap-1 w-fit ml-auto">
                                <Ban className="h-3 w-3" />
                                Revoked
                            </Badge>
                        ) : (
                            <Badge className="bg-green-600 hover:bg-green-700">Present</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="h-24 text-center">
                      No students have joined yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    );
}

