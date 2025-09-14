"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion } from "framer-motion";

type Task = {
  id: string;
  title: string;
  notes?: string;
  datetime: string; // stored in ISO format
  done?: boolean;
};

const STORAGE_KEY = "todo_calendar_tasks_v1";

function uid(prefix = "t") {
  return prefix + Math.random().toString(36).slice(2, 9);
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

// format date for input[type=datetime-local]
function formatDateISOLocal(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    "-" +
    pad(d.getMonth() + 1) +
    "-" +
    pad(d.getDate()) +
    "T" +
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes())
  );
}

export default function TodoCalendar() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [currentMonth, setCurrentMonth] = useState<Date>(
    startOfMonth(new Date())
  );
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [datetime, setDatetime] = useState<string>(
    formatDateISOLocal(new Date())
  );

  const timersRef = useRef<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // load tasks from localStorage (runs once)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        setTasks(JSON.parse(raw) as Task[]);
      }
    } catch {
      setTasks([]);
    }
  }, []);

  // persist tasks whenever they change
  useEffect(() => {
    if (tasks.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [tasks]);

  // prepare sound (runs once)
  useEffect(() => {
    const audio = new Audio();
    audio.src =
      "data:audio/wav;base64,//uQZAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAACcQCAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgAAAAAAAAAAAAAA==";
    audio.load();
    audioRef.current = audio;
  }, []);

  // stable helper: ask for notifications permission
  const ensureNotificationPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || !("Notification" in window))
      return false;
    if (Notification.permission === "granted") return true;
    if (Notification.permission === "denied") return false;
    try {
      const p = await Notification.requestPermission();
      return p === "granted";
    } catch {
      return false;
    }
  }, []);

  // stable triggerReminder so effect can depend on it
  const triggerReminder = useCallback(
    async (task: Task) => {
      try {
        await audioRef.current?.play();
      } catch {
        // ignore play failures
      }

      const hasPermission = await ensureNotificationPermission();
      if (hasPermission) {
        // show native notification
        new Notification(task.title || "Reminder", {
          body: task.notes || new Date(task.datetime).toLocaleString(),
        });
      } else {
        // fallback
        alert(
          `Reminder: ${task.title}\n${task.notes || new Date(task.datetime).toLocaleString()}`
        );
      }
    },
    [ensureNotificationPermission]
  );

  // reminders: set timeouts for upcoming tasks; depends on `tasks` and stable `triggerReminder`
  useEffect(() => {
    // clear old timers
    Object.values(timersRef.current).forEach((id) => window.clearTimeout(id));
    timersRef.current = {};

    const now = Date.now();
    for (const t of tasks) {
      if (t.done) continue;
      const ms = new Date(t.datetime).getTime() - now;
      if (ms <= 0) continue;
      // schedule reminder
      timersRef.current[t.id] = window.setTimeout(() => triggerReminder(t), ms);
    }

    return () => {
      Object.values(timersRef.current).forEach((id) => window.clearTimeout(id));
      timersRef.current = {};
    };
  }, [tasks, triggerReminder]);

  function addTask(e?: React.FormEvent) {
    e?.preventDefault();
    if (!title.trim()) return;

    const t: Task = {
      id: uid(),
      title: title.trim(),
      notes: notes.trim(),
      datetime: new Date(datetime).toISOString(), // save as ISO
      done: false,
    };

    setTasks((s) =>
      [...s, t].sort(
        (a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime()
      )
    );

    setTitle("");
    setNotes("");
    setDatetime(formatDateISOLocal(new Date()));
  }

  function toggleDone(id: string) {
    setTasks((s) => s.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  }

  function deleteTask(id: string) {
    if (confirm("Delete this task?")) {
      setTasks((s) => s.filter((t) => t.id !== id));
    }
  }

  const monthMatrix = useMemo(() => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    const startWeekDay = start.getDay();
    const days: (Date | null)[] = [];
    for (let i = 0; i < startWeekDay; i++) days.push(null);
    for (let d = 1; d <= end.getDate(); d++) {
      days.push(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), d));
    }
    while (days.length % 7 !== 0) days.push(null);
    const weeks: (Date | null)[][] = [];
    for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
    return weeks;
  }, [currentMonth]);

  function prevMonth() {
    setCurrentMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  }
  function nextMonth() {
    setCurrentMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  }
  function jumpToToday() {
    setCurrentMonth(startOfMonth(new Date()));
  }

  function tasksForDate(date: Date) {
    return tasks.filter((t) => {
      const dt = new Date(t.datetime);
      return dt.toDateString() === date.toDateString();
    });
  }

  return (
    <div className="w-screen h-screen bg-[linear-gradient(90deg,rgba(255,255,0,1)_0%,rgba(238,130,238,1)_100%)] p-4 md:p-6 lg:p-8 overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
        {/* Calendar */}
        <motion.div
          className="col-span-2 bg-white rounded-2xl shadow-lg p-4 sm:p-6 border border-gray-100 h-full overflow-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-gray-800">
                {currentMonth.toLocaleString(undefined, {
                  month: "long",
                  year: "numeric",
                })}
              </h2>
              <p className="text-sm text-gray-500">Plan and track your tasks</p>
            </div>
            <div className="flex gap-2">
              <button
                className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200"
                onClick={prevMonth}
              >
                ◀
              </button>
              <button
                className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200"
                onClick={nextMonth}
              >
                ▶
              </button>
              <button
                className="px-4 py-1.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700"
                onClick={jumpToToday}
              >
                Today
              </button>
            </div>
          </div>

          {/* Days of week */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 text-[10px] sm:text-xs md:text-sm font-semibold text-gray-600">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="text-center">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar days */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 mt-2 sm:mt-3">
            {monthMatrix.map((week, wi) => (
              <React.Fragment key={wi}>
                {week.map((day, di) => {
                  if (!day)
                    return (
                      <div
                        key={di}
                        className="h-16 sm:h-20 md:h-24 rounded-lg bg-gray-50 border"
                      />
                    );
                  const isToday =
                    day.toDateString() === new Date().toDateString();
                  const dayTasks = tasksForDate(day);
                  return (
                    <motion.div
                      key={di}
                      className={`h-16 sm:h-20 md:h-24 p-1 sm:p-2 rounded-lg border flex flex-col ${
                        isToday
                          ? "bg-blue-50 border-blue-300"
                          : "bg-white border-gray-200"
                      }`}
                      whileHover={{ scale: 1.02 }}
                    >
                      <div className="flex items-center justify-between text-[10px] sm:text-xs md:text-sm font-medium">
                        <span>{day.getDate()}</span>
                        <span className="text-[8px] sm:text-xs text-gray-400">
                          {day.toLocaleDateString(undefined, { weekday: "short" })}
                        </span>
                      </div>
                      <div className="mt-1 overflow-auto text-[9px] sm:text-xs space-y-1">
                        {dayTasks.length === 0 ? (
                          <div className="text-gray-300 italic">No tasks</div>
                        ) : (
                          dayTasks.map((t) => (
                            <div
                              key={t.id}
                              className={`flex justify-between items-center px-1 sm:px-2 py-0.5 rounded-md ${
                                t.done
                                  ? "bg-green-100 line-through text-gray-400"
                                  : "bg-blue-100"
                              }`}
                            >
                              <span className="truncate">{t.title}</span>
                              <div className="flex gap-1 text-[9px] sm:text-xs">
                                <button
                                  onClick={() => toggleDone(t.id)}
                                  className="hover:text-green-600"
                                >
                                  {t.done ? "↺" : "✓"}
                                </button>
                                <button
                                  onClick={() => deleteTask(t.id)}
                                  className="hover:text-red-600"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </motion.div>

        {/* Task form */}
        <motion.div
          className="bg-white rounded-2xl shadow-lg p-4 sm:p-6 border border-gray-100 h-full overflow-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h3 className="text-lg sm:text-xl font-semibold mb-4 text-gray-800">
            Add a Task
          </h3>
          <form onSubmit={addTask} className="space-y-3 sm:space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-600">
                Title
              </label>
              <input
                value={title}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setTitle(e.target.value)
                }
                className="mt-1 w-full rounded-lg border-gray-300 focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
                placeholder="Meeting with team"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600">
                Notes
              </label>
              <textarea
                value={notes}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setNotes(e.target.value)
                }
                className="mt-1 w-full rounded-lg border-gray-300 focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
                rows={2}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600">
                Date & Time
              </label>
              <input
                type="datetime-local"
                value={datetime}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setDatetime(e.target.value)
                }
                className="mt-1 w-full rounded-lg border-gray-300 focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 sm:py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm sm:text-base"
            >
              Add Task
            </button>
          </form>

          {/* Upcoming */}
          <div className="mt-6">
            <h4 className="font-medium text-gray-700">Upcoming</h4>
            <div className="mt-2 space-y-2 sm:space-y-3">
              {tasks.length === 0 ? (
                <p className="text-gray-400 italic">No scheduled tasks</p>
              ) : (
                tasks.map((t) => (
                  <motion.div
                    key={t.id}
                    className="p-2 sm:p-3 rounded-lg border flex justify-between items-start bg-gray-50"
                    whileHover={{ scale: 1.01 }}
                  >
                    <div>
                      <p
                        className={`font-medium text-sm sm:text-base ${
                          t.done ? "line-through text-gray-400" : "text-gray-800"
                        }`}
                      >
                        {t.title}
                      </p>
                      <p className="text-xs sm:text-sm text-gray-500">
                        {new Date(t.datetime).toLocaleString()}
                      </p>
                      {t.notes && (
                        <p className="text-xs sm:text-sm mt-1 text-gray-600">
                          {t.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col gap-1 sm:gap-2">
                      <button
                        onClick={() => toggleDone(t.id)}
                        className="text-xs sm:text-sm px-2 py-1 rounded-lg border hover:bg-green-100"
                      >
                        {t.done ? "Undo" : "Done"}
                      </button>
                      <button
                        onClick={() => deleteTask(t.id)}
                        className="text-xs sm:text-sm px-2 py-1 rounded-lg border hover:bg-red-100"
                      >
                        Delete
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}



