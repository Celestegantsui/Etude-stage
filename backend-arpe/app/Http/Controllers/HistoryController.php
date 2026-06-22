<?php

namespace App\Http\Controllers;

use App\Models\TaskHistory;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class HistoryController extends Controller
{
    /**
     * Retourne les archives mensuelles depuis task_histories
     * Format compatible avec MonthlyArchive du frontend
     */
    public function monthly()
    {
        // Récupérer toutes les entrées de task_histories groupées par mois
        $histories = TaskHistory::orderBy('created_at', 'asc')->get();

        if ($histories->isEmpty()) {
            return response()->json([]);
        }

        // Grouper par mois (format YYYY-MM)
        $grouped = $histories->groupBy(function ($item) {
            return \Carbon\Carbon::parse($item->created_at)->format('Y-m');
        });

        $archives = [];

        foreach ($grouped as $monthKey => $items) {
            $date = \Carbon\Carbon::createFromFormat('Y-m', $monthKey);
            $year = (int) $date->format('Y');
            $monthNumber = (int) $date->format('n');

            // Construire la liste des tâches pour ce mois
            $tasks = [];
            $seenTaskIds = [];

            foreach ($items as $item) {
                // Éviter les doublons de tâches (garder la dernière version)
                $taskId = $item->task_id;

                // Calculer le statut frontend
                $frontendStatus = 'in-progress';
                if ($item->status === 'terminé') {
                    $frontendStatus = 'completed';
                } elseif ($item->status === 'en attente') {
                    $frontendStatus = 'pending';
                }

                // Calculer les jours pour compléter
                $daysToComplete = null;
                $eventData = is_array($item->event_data) ? $item->event_data : json_decode($item->event_data, true);
                if ($eventData && isset($eventData['start_date']) && isset($eventData['end_date'])) {
                    $start = \Carbon\Carbon::parse($eventData['start_date']);
                    $end = \Carbon\Carbon::parse($eventData['end_date']);
                    $daysToComplete = $start->diffInDays($end);
                }

                // Techniciens assignés
                $assignedTo = 'Non affecté';
                if ($eventData && isset($eventData['technicians']) && !empty($eventData['technicians'])) {
                    $assignedTo = implode(', ', $eventData['technicians']);
                } elseif ($item->createdBy) {
                    $assignedTo = $item->createdBy;
                }

                if (!isset($seenTaskIds[$taskId])) {
                    $seenTaskIds[$taskId] = count($tasks);
                    $tasks[] = [
                        'id'             => (string) $taskId,
                        'title'          => $item->title ?? 'Sans titre',
                        'status'         => $frontendStatus,
                        'assignedTo'     => $assignedTo,
                        'createdDate'    => $item->created_at ? $item->created_at->toDateString() : null,
                        'completedDate'  => $frontendStatus === 'completed' ? $item->updated_at->toDateString() : null,
                        'daysToComplete' => $daysToComplete,
                    ];
                } else {
                    // Mettre à jour le statut si une entrée plus récente existe
                    $idx = $seenTaskIds[$taskId];
                    $tasks[$idx]['status'] = $frontendStatus;
                    if ($frontendStatus === 'completed') {
                        $tasks[$idx]['completedDate'] = $item->updated_at->toDateString();
                    }
                }
            }

            // Calculer les statistiques
            $totalTasks = count(array_unique(array_column($tasks, 'id')));
            $completedTasks = count(array_filter($tasks, fn($t) => $t['status'] === 'completed'));
            $pendingTasks = count(array_filter($tasks, fn($t) => $t['status'] === 'pending'));
            $inProgressTasks = count(array_filter($tasks, fn($t) => $t['status'] === 'in-progress'));
            $completionRate = $totalTasks > 0 ? round(($completedTasks / $totalTasks) * 100, 2) : 0;

            $completionTimes = array_filter(array_column($tasks, 'daysToComplete'), fn($d) => $d !== null);
            $avgTime = count($completionTimes) > 0
                ? round(array_sum($completionTimes) / count($completionTimes), 2)
                : 0;

            $archives[] = [
                'month'       => $monthKey,
                'year'        => $year,
                'monthNumber' => $monthNumber,
                'tasks'       => array_values($tasks),
                'meetings'    => [],
                'createdAt'   => $date->toISOString(),
                'stats'       => [
                    'completionRate'          => $completionRate,
                    'averageCompletionTime'   => $avgTime,
                    'totalTasks'              => $totalTasks,
                    'completedTasks'          => $completedTasks,
                    'pendingTasks'            => $pendingTasks,
                    'inProgressTasks'         => $inProgressTasks,
                    'totalMeetings'           => 0,
                    'meetingCompletionRate'   => 0,
                    'totalMeetingHours'       => 0,
                ],
            ];
        }

        // Trier par date décroissante
        usort($archives, function ($a, $b) {
            return strcmp($b['month'], $a['month']);
        });

        return response()->json($archives);
    }
}
 