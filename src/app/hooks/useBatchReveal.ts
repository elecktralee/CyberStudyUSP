import { useState, useCallback } from "react";

/**
 * Gerencia abertura para revisão de perguntas já respondidas,
 * evitando deslocamento involuntário ao corrigir um item anterior.
 */
export function useEditGuards() {
  const [editingIds, setEditingIds] = useState<Record<string, boolean>>({});

  const openForEdit = useCallback((id: string) => {
    setEditingIds((prev) => ({ ...prev, [id]: true }));
  }, []);

  const closeEdit = useCallback((id: string) => {
    setEditingIds((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const isEditing = useCallback((id: string) => Boolean(editingIds[id]), [editingIds]);

  const clearAllEdits = useCallback(() => {
    setEditingIds({});
  }, []);

  return { openForEdit, closeEdit, isEditing, clearAllEdits };
}
