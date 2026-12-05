import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  NotificationPopup,
  NotificationPopupData,
  NotificationToast,
  NotificationToastData,
  NotificationVariant,
} from '../components/NotificationPopup';
import type Ionicons from '@expo/vector-icons/Ionicons';

interface ToastOptions {
  title: string;
  message?: string;
  variant?: NotificationVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  durationMs?: number;
}

interface NotificationContextType {
  showNotification: (options: NotificationPopupData) => void;
  hideNotification: () => void;
  showToast: (options: ToastOptions) => void;
  hideToast: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(
  undefined,
);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [popupData, setPopupData] = useState<NotificationPopupData | null>(
    null,
  );
  const [popupVisible, setPopupVisible] = useState(false);

  const [toastData, setToastData] = useState<NotificationToastData | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastCounterRef = useRef(0);

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearToastTimer();
  }, [clearToastTimer]);

  const showNotification = useCallback((options: NotificationPopupData) => {
    setPopupData(options);
    setPopupVisible(true);
  }, []);

  const hideNotification = useCallback(() => {
    setPopupVisible(false);
    setPopupData(null);
  }, []);

  const hideToast = useCallback(() => {
    clearToastTimer();
    setToastData(null);
  }, [clearToastTimer]);

  const showToast = useCallback(
    ({ title, message, variant = 'success', icon, durationMs = 2800 }: ToastOptions) => {
      clearToastTimer();
      toastCounterRef.current += 1;
      setToastData({
        id: toastCounterRef.current,
        title,
        message,
        variant,
        icon,
      });

      toastTimerRef.current = setTimeout(() => {
        setToastData(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    [clearToastTimer],
  );

  return (
    <NotificationContext.Provider
      value={{
        showNotification,
        hideNotification,
        showToast,
        hideToast,
      }}
    >
      {children}
      <NotificationToast toast={toastData} onDismiss={hideToast} />
      <NotificationPopup
        visible={popupVisible}
        data={popupData}
        onDismiss={hideNotification}
      />
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error(
      'useNotification must be used within a NotificationProvider',
    );
  }
  return context;
};
