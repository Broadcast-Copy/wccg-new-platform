"use client";

import { Loader2 } from "lucide-react";
import { ArtistWelcome } from "@/components/artists/welcome";
import { SongList } from "@/components/artists/song-list";
import { useAuth } from "@/hooks/use-auth";

/** Visitors see what the page does; a signed-in artist sees their songs. */
export default function ArtistsPage() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="flex justify-center py-32"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  return user ? <SongList key={user.id} /> : <ArtistWelcome />;
}
