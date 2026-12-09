import { io, type Socket } from 'socket.io-client';
import { API_ORIGIN } from './api';
import { useAuthStore } from '../store/auth';

let socket: Socket | null = null;

export function connectSocket(): Socket | null {
  const token = useAuthStore.getState().token;
  if (!token) return null;
  if (socket?.connected) return socket;
  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }
  socket = io(API_ORIGIN, {
    auth: { token },
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnectionAttempts: 8,
  });
  return socket;
}

export function getSocket(): Socket | null {
  return socket ?? connectSocket();
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
