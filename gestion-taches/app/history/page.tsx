"use client";

import { useState, useEffect } from "react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  MonthlyArchive,
  getCurrentMonthKey,
} from "@/lib/historyStorage";
import { useAuth } from "@/lib/AuthContext";
import Link from "next/link";
import Image from "next/image";
import axios from "axios";

const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const COLORS = ["#10b981", "#f97316", "#ef4444", "#8b5cf6"];

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function HistoryPage() {
  // Vérifier que l'utilisateur est connecté et admin
  const { user } = useAuth();

  // États locaux pour les données d'archive et sélection du mois
  const [archives, setArchives] = useState<MonthlyArchive[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDemoButton, setShowDemoButton] = useState(false);

  // États pour la vue annuelle
  const [viewMode, setViewMode] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  // État pour l'animation de célébration annuelle
  const [showYearCelebration, setShowYearCelebration] = useState(false);

  // Chargement initial des archives depuis l'API Laravel
  useEffect(() => {
    const fetchArchives = async () => {
      try {
        // Récupérer le token depuis localStorage
        const token = localStorage.getItem("auth_token");

        const response = await axios.get(`${API_URL}/api/history/monthly`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          withCredentials: true,
        });

        const data: MonthlyArchive[] = response.data;
        setShowDemoButton(data.length === 0);

        const currentYear = 2026;
        const allYearKeys = MONTHS.map((_, index) => `${currentYear}-${String(index + 1).padStart(2, "0")}`);

        const dataMap = new Map(data.map((archive) => [archive.month, archive]));

        const allMonthArchives: MonthlyArchive[] = allYearKeys.map((monthKey, index) => {
          const existing = dataMap.get(monthKey);
          if (existing) return existing;

          return {
            month: monthKey,
            year: currentYear,
            monthNumber: index + 1,
            tasks: [],
            meetings: [],
            createdAt: new Date().toISOString(),
            stats: {
              completionRate: 0,
              averageCompletionTime: 0,
              totalTasks: 0,
              completedTasks: 0,
              pendingTasks: 0,
              inProgressTasks: 0,
              totalMeetings: 0,
              meetingCompletionRate: 0,
              totalMeetingHours: 0,
            },
          } as MonthlyArchive;
        });

        const pastArchives = data
          .filter((archive) => archive.year !== currentYear)
          .sort((a, b) => {
            const dateA = new Date(a.year, a.monthNumber - 1);
            const dateB = new Date(b.year, b.monthNumber - 1);
            return dateB.getTime() - dateA.getTime();
          });

        const mergedArchives = [...allMonthArchives, ...pastArchives].sort((a, b) => {
          const dateA = new Date(a.year, a.monthNumber - 1);
          const dateB = new Date(b.year, b.monthNumber - 1);
          return dateB.getTime() - dateA.getTime();
        });

        setArchives(mergedArchives);

        const currentMonth = getCurrentMonthKey();
        setSelectedMonth((prev) => prev || currentMonth);

        setChartData(
          mergedArchives.map((archive) => ({
            month: `${MONTHS[archive.monthNumber - 1].substring(0, 3)} ${archive.year}`,
            completionRate: archive.stats?.completionRate || 0,
            avgCompletionTime: archive.stats?.averageCompletionTime || 0,
            totalTasks: archive.stats?.totalTasks || 0,
            completedTasks: archive.stats?.completedTasks || 0,
            totalMeetings: archive.stats?.totalMeetings || 0,
          }))
        );
      } catch (error) {
        console.error("Erreur chargement historique:", error);
        setShowDemoButton(true);
      } finally {
        setLoading(false);
      }
    };

    fetchArchives();
  }, []);

  // Protection: only admins can access
  if (!user) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-600">Chargement...</p>
      </div>
    );
  }

  if (user.role !== "admin") {
    return (
      <div className="p-6 text-center">
        <h1 className="text-2xl font-bold text-red-600 mb-4">Accès refusé</h1>
        <p className="text-gray-600 mb-6">
          Seuls les administrateurs peuvent accéder à cette page.
        </p>
        <Link href="/tasks" className="text-blue-500 hover:underline">
          ← Retour aux tâches
        </Link>
      </div>
    );
  }

  const currentSelected = selectedMonth
    ? archives.find((a) => a.month === selectedMonth)
    : archives[0];

  const technicianTaskStats = currentSelected
    ? currentSelected.tasks.reduce((agg, task) => {
        const assigned = task.assignedTo || "Non affecté";
        if (!agg[assigned]) {
          agg[assigned] = { assigned: 0, completed: 0 };
        }
        agg[assigned].assigned += 1;
        if (task.status === "completed") {
          agg[assigned].completed += 1;
        }
        return agg;
      }, {} as Record<string, { assigned: number; completed: number }>)
    : {};

  const selectedMonthChartData = currentSelected
    ? [
        {
          month: `${MONTHS[currentSelected.monthNumber - 1].substring(0, 3)} ${currentSelected.year}`,
          completionRate: currentSelected.stats?.completionRate || 0,
          avgCompletionTime: currentSelected.stats?.averageCompletionTime || 0,
          totalTasks: currentSelected.stats?.totalTasks || 0,
          completedTasks: currentSelected.stats?.completedTasks || 0,
          totalMeetings: currentSelected.stats?.totalMeetings || 0,
        },
      ]
    : [];

  const displayedChartData = currentSelected ? selectedMonthChartData : chartData;

  // Calcul des années disponibles et stats annuelles
  const availableYears = Array.from(new Set(archives.map(a => a.year))).sort((a, b) => b - a);

  const selectedYearArchives = selectedYear
    ? archives.filter(a => a.year === selectedYear)
    : [];

  const yearlyStats = selectedYear
    ? {
        totalTasks: selectedYearArchives.reduce((sum, a) => sum + (a.stats?.totalTasks || 0), 0),
        completedTasks: selectedYearArchives.reduce((sum, a) => sum + (a.stats?.completedTasks || 0), 0),
        totalMeetings: selectedYearArchives.reduce((sum, a) => sum + (a.stats?.totalMeetings || 0), 0),
        completionRate: selectedYearArchives.length > 0
          ? Math.round(selectedYearArchives.reduce((sum, a) => sum + (a.stats?.completionRate || 0), 0) / selectedYearArchives.length)
          : 0,
        avgCompletionTime: selectedYearArchives.length > 0
          ? Math.round(selectedYearArchives.reduce((sum, a) => sum + (a.stats?.averageCompletionTime || 0), 0) / selectedYearArchives.length)
          : 0,
      }
    : null;

  const yearlyTechnicianStats = selectedYear
    ? selectedYearArchives.reduce((agg, archive) => {
        archive.tasks.forEach(task => {
          const assigned = task.assignedTo || "Non affecté";
          if (!agg[assigned]) {
            agg[assigned] = { assigned: 0, completed: 0 };
          }
          agg[assigned].assigned += 1;
          if (task.status === "completed") {
            agg[assigned].completed += 1;
          }
        });
        return agg;
      }, {} as Record<string, { assigned: number; completed: number }>)
    : {};

  // Évaluation des stats de l'année sélectionnée pour la célébration
  const selectedYearStats = selectedYear
    ? {
        totalTasks: selectedYearArchives.reduce((sum, a) => sum + (a.stats?.totalTasks || 0), 0),
        completedTasks: selectedYearArchives.reduce((sum, a) => sum + (a.stats?.completedTasks || 0), 0),
        completionRate: selectedYearArchives.length > 0
          ? Math.round(selectedYearArchives.reduce((sum, a) => sum + (a.stats?.completionRate || 0), 0) / selectedYearArchives.length)
          : 0,
      }
    : null;

  const isSelectedYearPerformanceGood = selectedYearStats ? selectedYearStats.completionRate > 70 : false;

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <p className="text-center text-gray-600">Loading history...</p>
      </div>
    );
  }

  if (archives.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <h1 className="text-3xl font-bold mb-6">Historique & Statistiques</h1>
        <div className="max-w-2xl bg-white rounded-lg shadow p-8 mx-auto text-center">
          <p className="text-gray-600 mb-4 text-lg">Aucune archive disponible pour le moment</p>
          <p className="text-gray-500 mb-8">
            Les archives mensuelles s'afficheront ici lorsque des tâches seront archivées.
          </p>
        </div>
      </div>
    );
  }

  // Animation de célébration annuelle
  if (showYearCelebration) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-600 via-pink-500 to-red-500 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-2xl w-full text-center relative overflow-hidden">
          {/* Logo ARPCE animé */}
          <div className="mb-8">
            <div className="relative w-32 h-32 mx-auto">
              <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full rotating" aria-hidden="true">
                <defs>
                  <path id="circlePath" d="M100,100 m-75,0 a75,75 0 1,1 150,0 a75,75 0 1,1 -150,0" />
                </defs>
                <text fontSize="12" fill="#374151">
                  <textPath href="#circlePath" startOffset="0">
                    Agence de Regulation des Postes des Communications et Electroniques du Congo
                  </textPath>
                </text>
              </svg>

              <div className="absolute inset-0 flex items-center justify-center z-10">
                <Image src="/logo.PNG" alt="Logo ARPCE" width={72} height={72} className="object-contain animate-bounce" />
              </div>
            </div>

            <h1 className="text-4xl font-bold text-gray-800 mb-2 animate-pulse">
              ARPCE
            </h1>
            <div className="text-2xl font-semibold text-purple-600 animate-bounce">
              Bon retour en {selectedYear} !
            </div>
          </div>

          {/* Message de performance */}
          <div className="mb-8 p-6 bg-gradient-to-r from-yellow-100 to-orange-100 rounded-lg">
            {isSelectedYearPerformanceGood ? (
              <div>
                <div className="text-3xl mb-4">🏆</div>
                <h2 className="text-2xl font-bold text-green-600 mb-2">
                  Félicitations !
                </h2>
                <p className="text-lg text-gray-700">
                  L'année {selectedYear} a été une réussite !
                  <br />
                  Taux d'achèvement : <span className="font-bold text-green-600">{selectedYearStats?.completionRate}%</span>
                </p>
              </div>
            ) : (
              <div>
                <div className="text-3xl mb-4">📈</div>
                <h2 className="text-2xl font-bold text-blue-600 mb-2">
                  Bonne année {selectedYear} !
                </h2>
                <p className="text-lg text-gray-700">
                  Cette année a été productive avec {selectedYearStats?.totalTasks} tâches réalisées.
                  <br />
                  Continuons à nous améliorer !
                </p>
              </div>
            )}
          </div>

          {/* Flèche pour continuer */}
          <button
            onClick={() => {
              setShowYearCelebration(false);
              setSelectedYear(selectedYear);
            }}
            className="inline-flex items-center px-8 py-4 bg-purple-600 hover:bg-purple-700 text-white font-bold text-lg rounded-full transition-all duration-300 transform hover:scale-105 shadow-lg"
          >
            <span className="mr-3">Voir les statistiques {selectedYear}</span>
            <span className="text-2xl animate-bounce">👉</span>
          </button>

          <style jsx>{`
            .rotating {
              transform-origin: 50% 50%;
              animation: spin 14s linear infinite;
            }
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">Historique & Statistiques</h1>
          <button
            onClick={() => setViewMode(viewMode === 'monthly' ? 'yearly' : 'monthly')}
            className="bg-purple-600 hover:bg-purple-700 text-white font-semibold py-2 px-4 rounded-lg transition"
          >
            {viewMode === 'monthly' ? 'Vue Annuelle' : 'Vue Mensuelle'}
          </button>
        </div>

        {/* Sélection du mois/année d'archive */}
        <div className="mb-8 bg-white rounded-lg shadow p-6">
          {viewMode === 'monthly' ? (
            <>
              <h2 className="text-lg font-semibold mb-4">Sélectionner un mois</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {archives.map((archive) => (
                  <button
                    key={archive.month}
                    onClick={() => setSelectedMonth(archive.month)}
                    className={`p-3 rounded-lg text-sm font-medium transition ${
                      selectedMonth === archive.month
                        ? "bg-blue-600 text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {MONTHS[archive.monthNumber - 1].substring(0, 3)}
                    <br />
                    {archive.year}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold mb-4">Sélectionner une année</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {availableYears.map((year) => (
                  <button
                    key={year}
                    onClick={() => {
                      setSelectedYear(year);
                      setShowYearCelebration(true);
                    }}
                    className={`p-3 rounded-lg text-sm font-medium transition ${
                      selectedYear === year
                        ? "bg-purple-600 text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {year}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Graphiques de performance */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">
              {viewMode === 'monthly' ? 'Taux d\'achèvement du mois sélectionné' : 'Taux d\'achèvement annuel'}
            </h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={viewMode === 'monthly' ? displayedChartData : (selectedYear ? [{
                year: selectedYear.toString(),
                completionRate: yearlyStats?.completionRate || 0,
              }] : [])}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey={viewMode === 'monthly' ? "month" : "year"} />
                <YAxis />
                <Tooltip
                  formatter={(value: any, name: any) => {
                    if (name === "Taux de réussite (%)") {
                      return [
                        `${value} %`,
                        viewMode === 'monthly'
                          ? `Ceci montre la part des tâches terminées sur le total pour ce mois`
                          : `Taux annuel`,
                      ];
                    }
                    return [value, name];
                  }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="completionRate"
                  stroke="#10b981"
                  name="Taux de réussite (%)"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">
              {viewMode === 'monthly' ? 'Temps moyen du mois sélectionné (jours)' : 'Temps moyen annuel (jours)'}
            </h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={viewMode === 'monthly' ? displayedChartData : (selectedYear ? [{
                year: selectedYear.toString(),
                avgCompletionTime: yearlyStats?.avgCompletionTime || 0,
              }] : [])}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey={viewMode === 'monthly' ? "month" : "year"} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="avgCompletionTime"
                  stroke="#f97316"
                  name="durée moyenne d'une tâche individuelle (du début à la fin)"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Task and Meeting Volume Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">
              {viewMode === 'monthly' ? 'Volume de tâches (mois sélectionné)' : 'Volume de tâches annuel'}
            </h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={viewMode === 'monthly' ? selectedMonthChartData : (selectedYear ? [{
                period: selectedYear.toString(),
                totalTasks: yearlyStats?.totalTasks || 0,
                completedTasks: yearlyStats?.completedTasks || 0,
              }] : [])}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey={viewMode === 'monthly' ? "month" : "period"} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="totalTasks" fill="#3b82f6" name="Total" />
                <Bar dataKey="completedTasks" fill="#10b981" name="Terminé" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">
              {viewMode === 'monthly' ? 'Réunions (mois sélectionné)' : 'Réunions annuelles'}
            </h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={viewMode === 'monthly' ? selectedMonthChartData : (selectedYear ? [{
                period: selectedYear.toString(),
                totalMeetings: yearlyStats?.totalMeetings || 0,
              }] : [])}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey={viewMode === 'monthly' ? "month" : "period"} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="totalMeetings" fill="#8b5cf6" name="Réunions" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Selected Month/Year Details */}
        {viewMode === 'monthly' && currentSelected && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-2xl font-bold mb-6">
              Détails - {MONTHS[currentSelected.monthNumber - 1]} {currentSelected.year}
            </h2>

            {/* Statistiques principales */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <div className="bg-green-50 p-4 rounded-lg">
                <p className="text-sm text-gray-600">Taux d'achèvement</p>
                <p className="text-2xl font-bold text-green-600">
                  {currentSelected.stats?.completionRate || 0}%
                </p>
              </div>
              <div className="bg-orange-50 p-4 rounded-lg">
                <p className="text-sm text-gray-600">Temps moyen</p>
                <p className="text-2xl font-bold text-orange-600">
                  {currentSelected.stats?.averageCompletionTime || 0} jours
                </p>
              </div>
              <div className="bg-blue-50 p-4 rounded-lg">
                <p className="text-sm text-gray-600">Tâches totales</p>
                <p className="text-2xl font-bold text-blue-600">
                  {currentSelected.stats?.totalTasks || 0}
                </p>
              </div>
              <div className="bg-purple-50 p-4 rounded-lg">
                <p className="text-sm text-gray-600">Réunions</p>
                <p className="text-2xl font-bold text-purple-600">
                  {currentSelected.stats?.totalMeetings || 0}
                </p>
              </div>
            </div>

            {/* Stats par technicien */}
            <div className="mb-8 bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h3 className="text-lg font-semibold mb-3">Répartition par technicien</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-100">
                      <th className="px-4 py-2 text-left">Technicien</th>
                      <th className="px-4 py-2 text-right">Tâches assignées</th>
                      <th className="px-4 py-2 text-right">Tâches terminées</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(technicianTaskStats).map(([tech, stats]) => (
                      <tr key={tech} className="border-b hover:bg-gray-100">
                        <td className="px-4 py-2">{tech}</td>
                        <td className="px-4 py-2 text-right">{stats.assigned}</td>
                        <td className="px-4 py-2 text-right">{stats.completed}</td>
                      </tr>
                    ))}
                    {!Object.keys(technicianTaskStats).length && (
                      <tr>
                        <td colSpan={3} className="px-4 py-3 text-center text-gray-500">
                          Aucun technicien associé à ce mois
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tableau des réunions archivées */}
            {currentSelected.meetings.length > 0 && (
              <div>
                <h3 className="text-lg font-semibold mb-4">Réunions archivées</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-gray-50">
                        <th className="px-4 py-2 text-left">Title</th>
                        <th className="px-4 py-2 text-left">Date</th>
                        <th className="px-4 py-2 text-left">Duration</th>
                        <th className="px-4 py-2 text-left">Participants</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentSelected.meetings.map((meeting) => (
                        <tr key={meeting.id} className="border-b hover:bg-gray-50">
                          <td className="px-4 py-2">{meeting.title}</td>
                          <td className="px-4 py-2">{meeting.date}</td>
                          <td className="px-4 py-2">{meeting.duration} min</td>
                          <td className="px-4 py-2">{meeting.participants.join(", ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Selected Year Details */}
        {viewMode === 'yearly' && selectedYear && yearlyStats && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-2xl font-bold mb-6">
              Détails Annuels - {selectedYear}
            </h2>

            {/* Statistiques principales annuelles */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <div className="bg-green-50 p-4 rounded-lg">
                <p className="text-sm text-gray-600">Taux d'achèvement annuel</p>
                <p className="text-2xl font-bold text-green-600">
                  {yearlyStats.completionRate}%
                </p>
              </div>
              <div className="bg-orange-50 p-4 rounded-lg">
                <p className="text-sm text-gray-600">Temps moyen annuel</p>
                <p className="text-2xl font-bold text-orange-600">
                  {yearlyStats.avgCompletionTime} jours
                </p>
              </div>
              <div className="bg-blue-50 p-4 rounded-lg">
                <p className="text-sm text-gray-600">Tâches totales</p>
                <p className="text-2xl font-bold text-blue-600">
                  {yearlyStats.totalTasks}
                </p>
              </div>
              <div className="bg-purple-50 p-4 rounded-lg">
                <p className="text-sm text-gray-600">Réunions totales</p>
                <p className="text-2xl font-bold text-purple-600">
                  {yearlyStats.totalMeetings}
                </p>
              </div>
            </div>

            {/* Stats par technicien annuelles */}
            <div className="mb-8 bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h3 className="text-lg font-semibold mb-3">Répartition annuelle par technicien</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-100">
                      <th className="px-4 py-2 text-left">Technicien</th>
                      <th className="px-4 py-2 text-right">Tâches assignées</th>
                      <th className="px-4 py-2 text-right">Tâches terminées</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(yearlyTechnicianStats).map(([tech, stats]) => (
                      <tr key={tech} className="border-b hover:bg-gray-100">
                        <td className="px-4 py-2">{tech}</td>
                        <td className="px-4 py-2 text-right">{stats.assigned}</td>
                        <td className="px-4 py-2 text-right">{stats.completed}</td>
                      </tr>
                    ))}
                    {!Object.keys(yearlyTechnicianStats).length && (
                      <tr>
                        <td colSpan={3} className="px-4 py-3 text-center text-gray-500">
                          Aucun technicien associé à cette année
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Graphique des mois de l'année */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-semibold mb-4">
                  Évolution mensuelle - {selectedYear}
                </h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={selectedYearArchives.map(archive => ({
                    month: MONTHS[archive.monthNumber - 1].substring(0, 3),
                    completionRate: archive.stats?.completionRate || 0,
                    avgCompletionTime: archive.stats?.averageCompletionTime || 0,
                  }))}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="completionRate"
                      stroke="#10b981"
                      name="Taux de réussite (%)"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-semibold mb-4">
                  Volume mensuel - {selectedYear}
                </h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={selectedYearArchives.map(archive => ({
                    month: MONTHS[archive.monthNumber - 1].substring(0, 3),
                    totalTasks: archive.stats?.totalTasks || 0,
                    completedTasks: archive.stats?.completedTasks || 0,
                  }))}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="totalTasks" fill="#3b82f6" name="Total" />
                    <Bar dataKey="completedTasks" fill="#10b981" name="Terminé" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}