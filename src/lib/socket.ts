import { io, Socket } from 'socket.io-client';
import { BACKEND_URL } from './api';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(BACKEND_URL || undefined, {
      autoConnect: true,
      transports: ['websocket', 'polling'],
      withCredentials: false,
    });
  }
  return socketInstance;
}
