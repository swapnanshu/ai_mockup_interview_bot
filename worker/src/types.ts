// Lightweight ID-only metadata embedded in RoomAgentDispatch and read by the worker (ADR 0007)
export interface InterviewJobMetadata {
  interviewId: string;
  attemptId: string;
  userId: string;
  userName: string;
}
