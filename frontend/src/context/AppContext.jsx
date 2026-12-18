import React, { createContext, useContext, useState, useEffect } from 'react';
import { taskService } from '../services/taskService';

const AppContext = createContext();

export const FOCUS_SECONDS = 25 * 60;
export const BREAK_SECONDS = 5 * 60;

export const AppProvider = ({ children }) => {
  // Theme state
  const [theme, setTheme] = useState(() => localStorage.getItem('cp_theme') || 'light');

  // Persistent Focus Timer state
  const [timerMode, setTimerMode] = useState('focus');
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);
  const [focusTaskId, setFocusTaskId] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('cp_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  useEffect(() => {
    if (!timerRunning) return undefined;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (timerMode === 'focus' && focusTaskId) {
            taskService.getTasks().then((list) => {
              const target = list.find((t) => t.id === focusTaskId);
              if (target) {
                taskService.updateTask(focusTaskId, {
                  focus_minutes: (target.focus_minutes || 0) + 25,
                }).catch(() => {});
              }
            }).catch(() => {});
          }
          const nextMode = timerMode === 'focus' ? 'break' : 'focus';
          setTimerMode(nextMode);
          return nextMode === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, timerMode, focusTaskId]);

  const switchTimerMode = (mode) => {
    setTimerRunning(false);
    setTimerMode(mode);
    setSecondsLeft(mode === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS);
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        timerMode,
        secondsLeft,
        timerRunning,
        setTimerRunning,
        switchTimerMode,
        focusTaskId,
        setFocusTaskId,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
