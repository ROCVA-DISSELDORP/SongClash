"use client";

export default function JoinRoomForm() {
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = (e.currentTarget.elements[0] as HTMLInputElement).value;
    // Extract room ID from full URL or bare ID
    const match = input.match(/room\/([a-f0-9-]{36})/);
    const roomId = match ? match[1] : input.trim();
    if (roomId) window.location.href = `/room/${roomId}`;
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        type="text"
        placeholder="Plak invite-link of room-ID"
        className="flex-1 px-4 py-2 bg-surface-overlay border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-brand text-sm"
      />
      <button
        type="submit"
        className="px-4 py-2 bg-brand hover:bg-brand-dark rounded-xl text-sm font-semibold transition-colors"
      >
        Joinen
      </button>
    </form>
  );
}
