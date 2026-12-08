"use server";

import type { QueryDocumentSnapshot } from "firebase-admin/firestore";

import { db } from "@/firebase/admin";
import type { AttemptDoc } from "@/lib/schemas/scoring";

export async function getInterviewsByUserId(
  userId: string,
): Promise<Interview[] | null> {
  const interviews = await db
    .collection("interviews")
    .where("userId", "==", userId)
    .orderBy("createdAt", "desc")
    .get();

  return interviews.docs.map((doc: QueryDocumentSnapshot) => ({
    id: doc.id,
    ...doc.data(),
  })) as Interview[];
}

export async function getInterviewById(id: string): Promise<Interview | null> {
  const interview = await db.collection("interviews").doc(id).get();
  if (!interview.exists) return null;

  return {
    id: interview.id,
    ...interview.data(),
  } as Interview;
}

/**
 * Fetches all Attempts owned by `userId` in a single batched Firestore query,
 * eliminating N+1 reads on the dashboard.
 */
export async function getAttemptsByUserId(
  userId: string,
): Promise<AttemptDoc[]> {
  if (!userId) return [];

  const querySnapshot = await db
    .collection("attempts")
    .where("userId", "==", userId)
    .get();

  if (querySnapshot.empty) return [];

  return querySnapshot.docs
    .map((doc: QueryDocumentSnapshot) => ({
      id: doc.id,
      ...doc.data(),
    }) as AttemptDoc)
    .sort(
      (a: AttemptDoc, b: AttemptDoc) =>
        (b.attemptNumber ?? 0) - (a.attemptNumber ?? 0),
    );
}

/**
 * Fetches all immutable Attempts for an interview owned by `userId`,
 * sorted newest first by `attemptNumber`.
 */
export async function getAttemptsByInterviewId(
  interviewId: string,
  userId: string,
): Promise<AttemptDoc[]> {
  if (!interviewId || !userId) return [];

  const querySnapshot = await db
    .collection("attempts")
    .where("interviewId", "==", interviewId)
    .where("userId", "==", userId)
    .get();

  if (querySnapshot.empty) return [];

  return querySnapshot.docs
    .map((doc: QueryDocumentSnapshot) => ({
      id: doc.id,
      ...doc.data(),
    }) as AttemptDoc)
    .sort((a: AttemptDoc, b: AttemptDoc) => (b.attemptNumber ?? 0) - (a.attemptNumber ?? 0));
}

/**
 * Fetches a single Attempt by ID, enforcing strict `userId` ownership (ADR 0005).
 */
export async function getAttemptById(
  attemptId: string,
  userId: string,
): Promise<AttemptDoc | null> {
  if (!attemptId || !userId) return null;

  const doc = await db.collection("attempts").doc(attemptId).get();
  if (!doc.exists) return null;

  const data = doc.data();
  if (!data || data.userId !== userId) return null;

  return {
    id: doc.id,
    ...data,
  } as AttemptDoc;
}
