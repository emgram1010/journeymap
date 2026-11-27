import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Bell,
  User,
  Plus,
  Sparkles,
} from 'lucide-react';
import { Job, Step, JobStatus, MainTab, Note } from './types';
import { INITIAL_JOBS } from './data/initialJobs';
import { TodayScreen } from './components/TodayScreen';
import { JobOverviewScreen } from './components/JobOverviewScreen';
import { StepExecutionScreen } from './components/StepExecutionScreen';
import { NotificationsScreen } from './components/NotificationsScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { OfflineBanner } from './components/OfflineBanner';
import { QuickActionSheet } from './components/QuickActionSheet';
import { StyleSheetModal } from './components/StyleSheetModal';
import { JobListSkeleton, StepDetailSkeleton } from './components/SkeletonLoader';

const STORAGE_KEY = 'pulsework_jobs_v1';
const TODAY_DATE = '2026-11-04';

export default function App() {
  // Theme state
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Navigation state
  const [activeTab, setActiveTab] = useState<MainTab>('today');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  // Date navigation state
  const [currentDate, setCurrentDate] = useState<string>(TODAY_DATE);

  // Connection & Offline Banner state
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  // Testing & verification simulators
  const [isSimulatingSaveError, setIsSimulatingSaveError] = useState<boolean>(false);
  const [isSimulatingLoading, setIsSimulatingLoading] = useState<boolean>(false);
  const [gloveMode, setGloveMode] = useState<boolean>(false);

  // Modals state
  const [isStyleSheetOpen, setIsStyleSheetOpen] = useState<boolean>(false);
  const [isQuickActionOpen, setIsQuickActionOpen] = useState<boolean>(false);

  // Jobs state
  const [jobs, setJobs] = useState<Job[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return INITIAL_JOBS;
  });

  // Sync dark class on document element
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Persist jobs changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
    } catch {
      // ignore
    }
  }, [jobs]);

  // Network listeners
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Format date helper
  const formatDisplayDate = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      return dateObj.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const handlePrevDay = () => {
    const [y, m, d] = currentDate.split('-').map(Number);
    const prev = new Date(y, m - 1, d - 1);
    const iso = prev.toISOString().split('T')[0];
    setCurrentDate(iso);
  };

  const handleNextDay = () => {
    const [y, m, d] = currentDate.split('-').map(Number);
    const next = new Date(y, m - 1, d + 1);
    const iso = next.toISOString().split('T')[0];
    setCurrentDate(iso);
  };

  const handleJumpToToday = () => {
    setCurrentDate(TODAY_DATE);
  };

  const handleGoToNextScheduledDay = () => {
    setCurrentDate(TODAY_DATE);
  };

  // Jobs for the active day
  const filteredJobs = jobs.filter((j) => j.date === currentDate);

  // Active Job & Step resolution
  const activeJob = selectedJobId ? jobs.find((j) => j.id === selectedJobId) || null : null;
  const activeStep =
    activeJob && selectedStepId ? activeJob.steps.find((s) => s.id === selectedStepId) || null : null;

  // Actions
  const handleUpdateStepStatus = (stepId: string, newStatus: JobStatus, reason?: string) => {
    if (!activeJob) return;

    const nowFormatted = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });

    setJobs((prevJobs) =>
      prevJobs.map((job) => {
        if (job.id !== activeJob.id) return job;
        const updatedSteps = job.steps.map((st) => {
          if (st.id !== stepId) return st;
          return {
            ...st,
            status: newStatus,
            blockedReason: newStatus === 'blocked' ? reason : st.blockedReason,
            skipReason: newStatus === 'skipped' ? reason : st.skipReason,
            completedAt: newStatus === 'done' ? nowFormatted : st.completedAt,
            completedBy: newStatus === 'done' ? 'Alex Morgan' : st.completedBy,
          };
        });
        return {
          ...job,
          steps: updatedSteps,
        };
      })
    );

    if (isOffline) {
      setPendingSyncCount((c) => c + 1);
    }
  };

  const handleAddStepNote = async (stepId: string, text: string): Promise<boolean> => {
    if (!activeJob) return false;

    const newNote: Note = {
      id: `note-${Date.now()}`,
      stepId,
      author: 'Alex Morgan',
      role: 'Performer',
      timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      text,
    };

    setJobs((prevJobs) =>
      prevJobs.map((job) => {
        if (job.id !== activeJob.id) return job;
        const updatedSteps = job.steps.map((st) => {
          if (st.id !== stepId) return st;
          return {
            ...st,
            notes: [...st.notes, newNote],
          };
        });
        return {
          ...job,
          steps: updatedSteps,
        };
      })
    );

    if (isOffline) {
      setPendingSyncCount((c) => c + 1);
    }

    return true;
  };

  const handleAddJobNote = (jobId: string, text: string) => {
    const newNote: Note = {
      id: `note-${Date.now()}`,
      author: 'Alex Morgan',
      role: 'Performer',
      timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      text,
    };

    setJobs((prevJobs) =>
      prevJobs.map((job) => {
        if (job.id !== jobId) return job;
        return {
          ...job,
          notes: [...job.notes, newNote],
        };
      })
    );

    if (isOffline) {
      setPendingSyncCount((c) => c + 1);
    }
  };

  const handleFinishJob = (jobId: string) => {
    const nowFormatted = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });

    setJobs((prevJobs) =>
      prevJobs.map((job) => {
        if (job.id !== jobId) return job;
        return {
          ...job,
          finishedAt: nowFormatted,
        };
      })
    );

    if (isOffline) {
      setPendingSyncCount((c) => c + 1);
    }
  };

  const handleGoToNextStep = () => {
    if (!activeJob || !activeStep) return;
    const currentIndex = activeJob.steps.findIndex((s) => s.id === activeStep.id);
    if (currentIndex >= 0 && currentIndex < activeJob.steps.length - 1) {
      setSelectedStepId(activeJob.steps[currentIndex + 1].id);
    }
  };

  const handleResetData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setJobs(INITIAL_JOBS);
    setSelectedJobId(null);
    setSelectedStepId(null);
    setCurrentDate(TODAY_DATE);
    setPendingSyncCount(0);
  };

  // Find job currently in progress for the central quick action
  const currentInProgressJob =
    jobs.find((j) => !j.finishedAt && j.steps.some((s) => s.status === 'in_progress')) ||
    activeJob ||
    filteredJobs[0] ||
    null;

  return (
    <div className={`min-h-screen bg-slate-50 dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100 ${gloveMode ? 'touch-glove' : ''}`}>
      {/* 1. Offline Banner: Thin banner at top */}
      <OfflineBanner
        isOffline={isOffline}
        pendingSyncCount={pendingSyncCount}
        onReconnectAttempt={() => {
          setIsOffline(false);
          setPendingSyncCount(0);
        }}
      />

      {/* 2. Primary Screen Rendering */}
      {isSimulatingLoading ? (
        <div className="max-w-2xl mx-auto pt-4">
          <div className="p-4 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Loading Simulation Active
            </span>
            <button
              onClick={() => setIsSimulatingLoading(false)}
              className="px-3 py-1 bg-blue-600 text-white rounded-lg text-xs font-semibold"
            >
              Exit Loading
            </button>
          </div>
          {selectedStepId ? <StepDetailSkeleton /> : <JobListSkeleton />}
        </div>
      ) : activeStep && activeJob ? (
        /* SCREEN 3: STEP EXECUTION */
        <StepExecutionScreen
          job={activeJob}
          step={activeStep}
          onBackToJob={() => setSelectedStepId(null)}
          onUpdateStepStatus={handleUpdateStepStatus}
          onAddNote={handleAddStepNote}
          onGoToNextStep={handleGoToNextStep}
          hasNextStep={
            activeJob.steps.findIndex((s) => s.id === activeStep.id) < activeJob.steps.length - 1
          }
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode((d) => !d)}
          simulateSaveError={isSimulatingSaveError}
        />
      ) : activeJob ? (
        /* SCREEN 2: JOB OVERVIEW */
        <JobOverviewScreen
          job={activeJob}
          allJobs={jobs}
          onBackToSchedule={() => setSelectedJobId(null)}
          onOpenStep={(stepId) => setSelectedStepId(stepId)}
          onSelectCameFromJob={(targetJobNumber) => {
            const found = jobs.find((j) => j.jobNumber === targetJobNumber);
            if (found) {
              setSelectedJobId(found.id);
              setSelectedStepId(null);
            }
          }}
          onFinishJob={handleFinishJob}
          onAddJobNote={handleAddJobNote}
        />
      ) : (
        /* SCREEN 1 & BOTTOM TABS */
        <>
          {activeTab === 'today' && (
            <TodayScreen
              currentDate={currentDate}
              todayString={TODAY_DATE}
              formattedDisplayDate={formatDisplayDate(currentDate)}
              isToday={currentDate === TODAY_DATE}
              jobs={filteredJobs}
              onSelectJob={(jobId) => {
                setSelectedJobId(jobId);
                setSelectedStepId(null);
              }}
              onPrevDay={handlePrevDay}
              onNextDay={handleNextDay}
              onJumpToToday={handleJumpToToday}
              onGoToNextScheduledDay={handleGoToNextScheduledDay}
              onOpenStyleSheet={() => setIsStyleSheetOpen(true)}
              onToggleSimulateSkeleton={() => setIsSimulatingLoading(true)}
              isSimulatingLoading={isSimulatingLoading}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsScreen
              onGoToJob={(jobId) => {
                setSelectedJobId(jobId);
                setSelectedStepId(null);
                setActiveTab('today');
              }}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileScreen
              isDarkMode={isDarkMode}
              onToggleDarkMode={() => setIsDarkMode((d) => !d)}
              isOffline={isOffline}
              onToggleOffline={() => setIsOffline((o) => !o)}
              isSimulatingSaveError={isSimulatingSaveError}
              onToggleSaveError={() => setIsSimulatingSaveError((e) => !e)}
              gloveMode={gloveMode}
              onToggleGloveMode={() => setGloveMode((g) => !g)}
              onResetData={handleResetData}
              onOpenStyleSheet={() => setIsStyleSheetOpen(true)}
            />
          )}
        </>
      )}

      {/* 3. Bottom Tab Bar (Navigation Anchor)
          Hidden when executing inside a specific step for maximum focus and zero accidental mis-taps.
          Shows on Today, Notifications, Profile, and Job overview!
      */}
      {!selectedStepId && (
        <nav
          aria-label="Primary mobile navigation"
          className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-lg"
        >
          <div className="max-w-md mx-auto grid grid-cols-3 items-center h-16 px-4 relative">
            {/* Tab 1: Today */}
            <button
              onClick={() => {
                setActiveTab('today');
                setSelectedJobId(null);
                setSelectedStepId(null);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                activeTab === 'today' && !selectedJobId
                  ? 'text-blue-600 dark:text-blue-400 font-bold'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              aria-label="Today schedule tab"
            >
              <Calendar className="w-5 h-5" />
              <span className="text-[11px] font-semibold mt-1">Today</span>
            </button>

            {/* Central Round Quick Action Button:
                "Optional: one central round action button for quick actions on the current job
                (Add note, Add photo, Report a problem). Show it as a later idea, not required."
            */}
            <div className="flex items-center justify-center">
              <button
                onClick={() => setIsQuickActionOpen(true)}
                className="w-12 h-12 -mt-5 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-xl shadow-blue-600/30 flex items-center justify-center transition-transform active:scale-95 border-2 border-white dark:border-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label="Quick actions for active job"
                title="Quick action menu"
              >
                <Plus className="w-6 h-6" />
              </button>
            </div>

            {/* Tab 2 & 3 right group */}
            <div className="grid grid-cols-2">
              <button
                onClick={() => {
                  setActiveTab('notifications');
                  setSelectedJobId(null);
                  setSelectedStepId(null);
                }}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  activeTab === 'notifications'
                    ? 'text-blue-600 dark:text-blue-400 font-bold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                aria-label="Notifications tab"
              >
                <Bell className="w-5 h-5" />
                <span className="text-[11px] font-semibold mt-1">Alerts</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('profile');
                  setSelectedJobId(null);
                  setSelectedStepId(null);
                }}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  activeTab === 'profile'
                    ? 'text-blue-600 dark:text-blue-400 font-bold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                aria-label="Profile and settings tab"
              >
                <User className="w-5 h-5" />
                <span className="text-[11px] font-semibold mt-1">Profile</span>
              </button>
            </div>
          </div>
        </nav>
      )}

      {/* 4. Global Modals */}
      <QuickActionSheet
        isOpen={isQuickActionOpen}
        activeJob={currentInProgressJob}
        onClose={() => setIsQuickActionOpen(false)}
        onAddNote={(jobId, text) => handleAddJobNote(jobId, text)}
        onReportProblem={(jobId, issue) => handleAddJobNote(jobId, `[Problem Reported]: ${issue}`)}
      />

      <StyleSheetModal
        isOpen={isStyleSheetOpen}
        onClose={() => setIsStyleSheetOpen(false)}
      />
    </div>
  );
}
