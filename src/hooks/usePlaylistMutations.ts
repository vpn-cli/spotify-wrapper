import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createPlaylist, updatePlaylist, addItemsToPlaylist, removeItemsFromPlaylist, reorderPlaylistItems, removePlaylistFromLibrary } from '@/lib/spotify/playlists';
import { useToastStore } from '@/store/toastStore';
import { useSpotifySession } from './useSpotify';

/** Says that a change did not reach Spotify. Without it, the list on screen would look changed. */
const showFailure = (message: string) => () => useToastStore.getState().showToast({ message });

export function usePlaylistMutations() {
  const queryClient = useQueryClient();
  const { data: sessionData } = useSpotifySession();
  
  const create = useMutation({
    mutationFn: async (data: { name: string, description?: string, public?: boolean }) => {
      return await createPlaylist(data);
    },
    onError: showFailure("Couldn't create the playlist"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlists'] });
    }
  });

  const update = useMutation({
    mutationFn: async ({ playlistId, data }: { playlistId: string, data: { name?: string, description?: string, public?: boolean } }) => {
      await updatePlaylist(playlistId, data);
      return playlistId;
    },
    onError: showFailure("Couldn't save the playlist"),
    onSuccess: (playlistId) => {
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlist', playlistId] });
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlists'] });
    }
  });

  const addItems = useMutation({
    mutationFn: async ({ playlistId, uris }: { playlistId: string, uris: string[] }) => {
      return await addItemsToPlaylist(playlistId, uris);
    },
    onError: showFailure("Couldn't add the song to the playlist"),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlist', variables.playlistId] });
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlistItems', variables.playlistId] });
    }
  });

  const removeItems = useMutation({
    mutationFn: async ({ playlistId, uri, snapshot_id }: { playlistId: string, uri: string, snapshot_id?: string }) => {
      return await removeItemsFromPlaylist(playlistId, uri, snapshot_id);
    },
    onError: showFailure("Couldn't remove the song from the playlist"),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlist', variables.playlistId] });
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlistItems', variables.playlistId] });
    }
  });

  const reorderItems = useMutation({
    mutationFn: async ({ playlistId, range_start, insert_before, snapshot_id }: { playlistId: string, range_start: number, insert_before: number, snapshot_id?: string }) => {
      return await reorderPlaylistItems(playlistId, range_start, insert_before, snapshot_id);
    },
    onError: showFailure("Couldn't move the song"),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlist', variables.playlistId] });
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlistItems', variables.playlistId] });
    }
  });

  const removePlaylist = useMutation({
    mutationFn: async (playlistId: string) => {
      return await removePlaylistFromLibrary(playlistId);
    },
    onSuccess: (_, playlistId) => {
      queryClient.invalidateQueries({ queryKey: ['spotify', 'playlists'] });
      queryClient.removeQueries({ queryKey: ['spotify', 'playlist', playlistId] });
      queryClient.removeQueries({ queryKey: ['spotify', 'playlistItems', playlistId] });
    }
  });

  return {
    create,
    update,
    addItems,
    removeItems,
    reorderItems,
    removePlaylist,
  };
}
