"use client";

import { useRoom } from "@/hooks/useRoom";
import { useGameState } from "@/hooks/useGameState";
import { Room, Participant, Profile } from "@/types";
import Lobby from "./Lobby";
import GameBoard from "./GameBoard";
import Scoreboard from "./Scoreboard";

interface RoomClientProps {
  initialRoom: Room;
  initialParticipants: (Participant & {
    profile: Pick<Profile, "username" | "avatar_url">;
  })[];
  currentUserId: string;
  currentUserProfile: Profile | null;
}

export default function RoomClient({
  initialRoom,
  initialParticipants,
  currentUserId,
  currentUserProfile,
}: RoomClientProps) {
  const { room, participants } = useRoom(
    initialRoom,
    initialParticipants,
    currentUserId
  );

  const gameState = useGameState(room, currentUserId);

  const isHost = room.host_id === currentUserId;

  if (room.status === "finished") {
    return (
      <Scoreboard
        room={room}
        participants={participants}
        currentUserId={currentUserId}
        isHost={isHost}
      />
    );
  }

  if (room.status === "playing") {
    return (
      <GameBoard
        room={room}
        participants={participants}
        currentUserId={currentUserId}
        currentUserProfile={currentUserProfile}
        gameState={gameState}
      />
    );
  }

  return (
    <Lobby
      room={room}
      participants={participants}
      currentUserId={currentUserId}
      isHost={isHost}
    />
  );
}
