"use client";

import { useState, useEffect } from "react";
import axios from "@/lib/axiosConfig"; // Importer depuis axiosConfig qui a l'intercepteur
import { useNotifications } from "@/lib/NotificationContext";
import { useAuth } from "@/lib/AuthContext";
import Link from "next/link";

interface Task {
  id: number;
  title: string;
  description: string;
  status: string;
  createdBy: string | number;
  technician_id?: number;
  technician_ids?: number[];
  technician_name?: string;
  technicians?: Array<{ id: number; name?: string }>;
  start_date?: string;
  end_date?: string;
}

export default function TasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [processing, setProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Charger les tâches depuis Laravel
  useEffect(() => {
    axios
      .get("/api/tasks")
      .then((res) => {
        console.log("Données brutes de l'API (tasks):", res.data);
        const transformedTasks = res.data.map((task: any) => ({
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          createdBy: task.createdBy || task.technician_id || task.technician?.id,
          technician_id: task.technician_id || task.technician?.id,
          technician_name: task.technician_name || task.technician?.name || task.createdBy,
          technician_ids:
            task.technician_ids ??
            (Array.isArray(task.technicians)
              ? task.technicians.map((t: any) => t.id)
              : task.technician_id
                ? [task.technician_id]
                : task.technician?.id
                  ? [task.technician.id]
                  : []),
          start_date: task.start_date,
          end_date: task.end_date,
        }));
        console.log("Tâches transformées (tasks):", transformedTasks);
        setTasks(transformedTasks);
      })
      .catch((err) => console.error(err));
  }, []);

  // États du formulaire
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newStatus, setNewStatus] = useState("en cours");
  const [newTechnicianIds, setNewTechnicianIds] = useState<string[]>([]);
  const [newStartDate, setNewStartDate] = useState("");
  const [newEndDate, setNewEndDate] = useState("");

  // Liste des techniciens
  const [technicians, setTechnicians] = useState<any[]>([]);

  // Notification context
  const { addNotification } = useNotifications();

  // Charger les techniciens depuis le backend
  useEffect(() => {
    axios
      .get("http://127.0.0.1:8000/api/technicians")
      .then((res) => {
        setTechnicians(res.data || []);
      })
      .catch((err) => console.error("Erreur chargement techniciens:", err));
  }, []);

  // Ajouter ou modifier une tâche
  const resetModalForm = () => {
    setShowModal(false);
    setEditingId(null);
    setNewTitle("");
    setNewDescription("");
    setNewStatus("en cours");
    setNewTechnicianIds([]);
    setNewStartDate("");
    setNewEndDate("");
  };

  const saveTask = async () => {
    if (!newTitle.trim() || newTechnicianIds.length === 0) return;
    const technician_ids = newTechnicianIds
      .map((id) => parseInt(id, 10))
      .filter((n) => Number.isFinite(n));
    if (technician_ids.length === 0) return;

    console.log(
      "Payload technician_ids:",
      technician_ids,
      "editingId:",
      editingId,
    );

    setIsSaving(true);
    try {
      const techNames =
        technician_ids
          .map((id) => technicians.find((t) => t.id === id)?.name)
          .filter(Boolean)
          .join(", ") || technician_ids.join(", ");

      if (editingId) {
        // Modification
        await axios.put(
          `http://127.0.0.1:8000/api/tasks/${editingId}`,
          {
            title: newTitle,
            description: newDescription,
            status: newStatus,
            technician_ids,
            start_date: newStartDate || null,
            end_date: newEndDate || null,
          },
        );
        addNotification(
          `Tâche modifiée : "${newTitle}" pour ${techNames} (${technician_ids.length} technicien(s))`,
        );
      } else {
        // Création
        await axios.post("http://127.0.0.1:8000/api/tasks", {
          title: newTitle,
          description: newDescription,
          status: newStatus,
          technician_ids,
          start_date: newStartDate || null,
          end_date: newEndDate || null,
        });
        addNotification(
          `Nouvelle tâche créée : "${newTitle}" pour ${techNames} (${technician_ids.length} technicien(s))`,
        );
      }

      // Recharger toutes les tâches
      const listRes = await axios.get("http://127.0.0.1:8000/api/tasks");
      const transformedTasks = listRes.data.map((task: any) => ({
        id: task.id,
        title: task.title,
        description: task.description,
        status: task.status,
        createdBy: task.createdBy || task.technician_id || task.technician?.id,
        technician_id: task.technician_id || task.technician?.id,
        technician_name:
          task.technician_name ||
          task.technician?.name ||
          task.createdBy,
        technician_ids:
          task.technician_ids ??
          (Array.isArray(task.technicians)
            ? task.technicians.map((t: any) => t.id)
            : task.technician_id
              ? [task.technician_id]
              : task.technician?.id
                ? [task.technician.id]
                : []),
        start_date: task.start_date,
        end_date: task.end_date,
      }));
      console.log("Tâches rechargées:", transformedTasks);
      setTasks(transformedTasks);

      resetModalForm();
    } catch (err: any) {
      console.error("Erreur saveTask complète:", err);
      console.error("Erreur response:", err?.response);
      console.error("Erreur response data:", err?.response?.data);
      
      let serverMessage = "Erreur inconnue";
      
      if (err?.response?.data) {
        const serverData = err.response.data;
        if (typeof serverData === "string") {
          serverMessage = serverData;
        } else if (serverData?.message) {
          serverMessage = serverData.message;
        } else if (serverData?.error) {
          serverMessage = serverData.error;
        } else {
          serverMessage = JSON.stringify(serverData);
        }
      } else if (err?.message) {
        serverMessage = err.message;
      }

      console.log("Message finalisé:", serverMessage);
      addNotification(
        `Erreur ${editingId ? "modification" : "création"}: ${serverMessage}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const openEditModal = (task: Task) => {
    setEditingId(task.id);
    setNewTitle(task.title);
    setNewDescription(task.description);
    setNewStatus(task.status);
    // Le backend peut retourner soit `technician_ids`, soit un seul `technician_id`.
    if (task.technician_ids && task.technician_ids.length > 0) {
      setNewTechnicianIds(task.technician_ids.map(String));
    } else if (task.technician_id) {
      setNewTechnicianIds([String(task.technician_id)]);
    } else if (task.createdBy !== undefined && task.createdBy !== null) {
      const createdByStr = String(task.createdBy);
      const matchedTechnicianId =
        technicians.find(
          (t) => t.name === createdByStr || String(t.id) === createdByStr,
        )?.id ?? null;
      setNewTechnicianIds([matchedTechnicianId ? String(matchedTechnicianId) : createdByStr]);
    } else {
      setNewTechnicianIds([]);
    }
    setNewStartDate(task.start_date || "");
    setNewEndDate(task.end_date || "");
    setShowModal(true);
  };

  const closeModal = () => {
    resetModalForm();
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === tasks.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(tasks.map(t => t.id)));
    }
  };

  const deleteSelectedTasks = async () => {
    if (selectedIds.size === 0) return;

    const count = selectedIds.size;
    if (!confirm(`Voulez-vous vraiment supprimer ${count} tâche${count > 1 ? "s" : ""} ?`)) {
      return;
    }

    setProcessing(true);
    try {
      const deletePromises = Array.from(selectedIds).map((id) =>
        axios.delete(`http://127.0.0.1:8000/api/tasks/${id}`)
      );
      await Promise.all(deletePromises);

      setTasks(tasks.filter(t => !selectedIds.has(t.id)));
      setSelectedIds(new Set());
      addNotification(`${count} tâche${count > 1 ? "s" : ""} supprimée${count > 1 ? "s" : ""}`);
    } catch (error) {
      console.error("Erreur suppression:", error);
      addNotification("Erreur lors de la suppression");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-3">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Liste des tâches</h1>
        {user && (
          <div className="text-xs">
            <span className="font-semibold">{user.name}</span>
            <span className="ml-2 px-2 py-1 rounded-full text-white text-xs"
              style={{
                backgroundColor: user.role === "admin" ? "#ef4444" : "#3b82f6"
              }}
            >
              {user.role === "admin" ? "👨‍💼 Admin" : "👷 Technicien"}
            </span>
          </div>
        )}
      </div>
      {/* Boutons d'action */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <button
          onClick={() => setShowModal(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm"
        >
          ➕ Créer une tâche
        </button>
        
        {user?.role === "admin" && (
          <Link
            href="/deleted-tasks"
            className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm"
          >
            🗑️ Tâches supprimées
          </Link>
        )}

        {selectedIds.size > 0 && (
          <>
            <button
              onClick={toggleSelectAll}
              className="bg-gray-500 text-white px-4 py-2 rounded-lg hover:bg-gray-600 text-sm"
            >
              {selectedIds.size === tasks.length ? "Désélectionner tout" : "Sélectionner tout"}
            </button>
            {user?.role === "admin" && (
              <button
                onClick={deleteSelectedTasks}
                disabled={processing}
                className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50 text-sm"
              >
                {processing ? "Suppression..." : `Supprimer ${selectedIds.size}`}
              </button>
            )}
          </>
        )}
      </div>

      {/* Tableau compact - Tout visible sans scrollbar */}
      <div className="bg-white p-3 rounded-xl shadow">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="text-left border-b bg-gray-50">
              {user?.role === "admin" && (
                <th className="py-2 px-2">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === tasks.length && tasks.length > 0}
                    onChange={toggleSelectAll}
                    disabled={tasks.length === 0}
                    className="w-3 h-3 cursor-pointer"
                  />
                </th>
              )}
              <th className="py-2 px-2">#</th>
              <th className="py-2 px-2">Titre</th>
              <th className="py-2 px-2">Créée par</th>
              <th className="py-2 px-2">Techniciens</th>
              <th className="py-2 px-2">Début</th>
              <th className="py-2 px-2">Fin</th>
              <th className="py-2 px-2">Statut</th>
              <th className="py-2 px-2">Description</th>
              <th className="py-2 px-2">Actions</th>
            </tr>
          </thead>

          <tbody>
            {tasks.map((t) => {
              const technicianName = technicians.find(
                (tech) => tech.id === t.createdBy
              )?.name || t.createdBy;

              const assignedIds = Array.isArray(t.technician_ids)
                ? t.technician_ids
                : t.technician_id
                  ? [t.technician_id]
                  : [];
              const assignedNames = assignedIds
                .map((id) => technicians.find((tech) => String(tech.id) === String(id))?.name)
                .filter(Boolean)
                .join(", ");
              const assignedDisplay = assignedNames || (assignedIds.length ? assignedIds.join(", ") : "-");
              const isSelected = selectedIds.has(t.id);
              return (
                <tr 
                  key={t.id} 
                  className={`border-b hover:bg-gray-50 ${isSelected ? "bg-blue-50" : ""}`}
                >
                  {user?.role === "admin" && (
                    <td className="py-2 px-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(t.id)}
                        className="w-3 h-3 cursor-pointer"
                      />
                    </td>
                  )}
                  <td className="py-2 px-2">{t.id}</td>
                  <td className="py-2 px-2 font-medium">{t.title}</td>
                  <td className="py-2 px-2">{technicianName}</td>
                  <td className="py-2 px-2">{assignedDisplay}</td>
                  <td className="py-2 px-2">
                    {t.start_date ? new Date(t.start_date).toLocaleDateString("fr-FR") : "-"}
                  </td>
                  <td className="py-2 px-2">
                    {t.end_date ? new Date(t.end_date).toLocaleDateString("fr-FR") : "-"}
                  </td>
                  <td
                    className={`py-2 px-2 font-semibold ${
                      t.status === "terminé" ? "text-green-600" : "text-orange-500"
                    }`}
                  >
                    {t.status}
                  </td>
                  <td className="py-2 px-2 text-gray-600">{t.description}</td>
                  <td className="py-2 px-2">
                    <div className="flex gap-1">
                      <button
                        onClick={() => openEditModal(t)}
                        className="bg-blue-500 text-white px-2 py-1 rounded hover:bg-blue-600 text-xs"
                      >
                        Modifier
                      </button>
                      {user?.role === "admin" && (
                        <button
                          onClick={() => {
                            if (confirm(`Supprimer "${t.title}" ?`)) {
                              axios
                                .delete(`http://127.0.0.1:8000/api/tasks/${t.id}`)
                                .then(() => {
                                  setTasks(tasks.filter(task => task.id !== t.id));
                                  addNotification(`"${t.title}" supprimée`);
                                })
                                .catch((err) => {
                                  console.error("Erreur suppression:", err);
                                  addNotification("Erreur lors de la suppression");
                                });
                            }
                          }}
                          className="bg-red-500 text-white px-2 py-1 rounded hover:bg-red-600 text-xs"
                        >
                          Supprimer
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {isSaving && (
        <div className="fixed inset-0 flex items-center justify-center backdrop-blur-md z-50">
          <div className="bg-white bg-opacity-80 p-4 rounded text-black text-xl">Chargement...</div>
        </div>
      )}

      {/* POP-UP */}
      {showModal && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-40">
          <div className="bg-white p-6 rounded-xl w-full max-w-md shadow-xl">
            <h2 className="text-2xl font-bold mb-4">
              {editingId ? "Modifier la tâche" : "Créer une tâche"}
            </h2>

            <input
              type="text"
              placeholder="Titre de la tâche"
              className="w-full p-3 border rounded mb-4"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />

            <textarea
              placeholder="Description"
              className="w-full p-3 border rounded mb-4"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
            />

            <div className="flex gap-4 mb-4">
              <div className="flex-1">
                <label className="block text-sm font-medium mb-1">
                  Date de début
                </label>
                <input
                  type="date"
                  className="w-full p-3 border rounded"
                  value={newStartDate}
                  onChange={(e) => setNewStartDate(e.target.value)}
                />
              </div>

              <div className="flex-1">
                <label className="block text-sm font-medium mb-1">
                  Date de fin
                </label>
                <input
                  type="date"
                  className="w-full p-3 border rounded"
                  value={newEndDate}
                  onChange={(e) => setNewEndDate(e.target.value)}
                />
              </div>
            </div>

            <select
              className="w-full p-3 border rounded mb-4"
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
            >
              <option value="en cours">En cours</option>
              <option value="terminé">Terminé</option>
            </select>

            <label className="block text-sm font-medium mb-1">
              Techniciens (multi-select)
            </label>
            <div className="w-full p-3 border rounded mb-4 max-h-32 overflow-y-auto bg-white">
              <p className="text-xs text-gray-600 mb-2">Cochez un ou plusieurs techniciens.</p>
              {technicians && technicians.length > 0 ? (
                technicians.map((tech: any) => {
                  const idStr = String(tech.id);
                  const checked = newTechnicianIds.includes(idStr);
                  return (
                    <label
                      key={tech.id}
                      className="flex items-center gap-2 py-1 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setNewTechnicianIds((prev) =>
                            prev.includes(idStr)
                              ? prev.filter((x) => x !== idStr)
                              : [...prev, idStr],
                          );
                        }}
                      />
                      <span className="text-sm">{tech.name}</span>
                    </label>
                  );
                })
              ) : (
                <p className="text-sm text-gray-500">Aucun technicien disponible</p>
              )}
            </div>

            <div className="flex justify-end space-x-3">
              <button
                onClick={closeModal}
                className="px-4 py-2 bg-gray-300 rounded hover:bg-gray-400"
              >
                Annuler
              </button>

              <button
                onClick={saveTask}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                {editingId ? "Mettre à jour" : "Créer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}