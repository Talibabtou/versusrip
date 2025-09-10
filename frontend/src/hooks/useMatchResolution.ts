import { AppDispatch, RootState } from "@/redux";
import { useUserStats } from "@/redux/hooks/specialized";
import {
  clearResolution,
  MatchResolutionResult,
  setUserMatchResolution,
} from "@/redux/slices/matchResolutionSlice";
import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSimpleNotifications } from "./useSimpleNotifications";

// Interface pour les événements de résolution de match
interface MatchResolutionEvent {
  type: "match_resolution";
  data: {
    matchId: string;
    refunds?: Array<{
      betId: string;
      userId: string;
      userWallet: string; // 🆕 AJOUT : userWallet depuis le backend
      amount: number;
      team: "red" | "blue";
      payout: number;
      transactionHash: string;
    }>;
    payouts?: Array<{
      betId: string;
      userId: string;
      userWallet: string; // 🆕 AJOUT : userWallet depuis le backend
      amount: number;
      team: "red" | "blue";
      payout: number;
      transactionHash: string;
      referrerRoyalty?: number;
    }>;
    timestamp: string;
  };
}

/**
 * Hook SSE pour écouter les événements de résolution de match (refund/payout)
 * Filtre automatiquement les résultats pour l'utilisateur connecté
 */
export const useMatchResolution = () => {
  const dispatch = useDispatch<AppDispatch>();
  const eventSourceRef = useRef<EventSource | null>(null);

  // Récupération des données nécessaires depuis Redux
  const userStats = useUserStats();
  const matchResolution = useSelector(
    (state: RootState) => state.matchResolution
  );

  // 🆕 AJOUT : Notifications pour les résolutions
  const { notifyPayoutReceived, notifyRefundReceived } =
    useSimpleNotifications();

  // 🛡️ Protection contre les notifications multiples
  const processedEventsRef = useRef<Set<string>>(new Set());

  // Initialisation de la connexion SSE
  useEffect(() => {
    /*console.log(`🔍 [useMatchResolution] ===== DEBUG CONNEXION =====`);
    console.log(`   userStats:`, userStats);
    console.log(
      `   userStats?.userStats?.wallet:`,
      userStats?.userStats?.wallet
    );
    console.log(`   Wallet connecté ?: ${!!userStats?.userStats?.wallet}`);
    console.log(`   ================================================`);
*/
    if (!userStats?.userStats?.wallet) {
      /*console.log(
        "🔌 Wallet non connecté, pas de connexion SSE pour match resolution"
      );*/
      return;
    }

    //console.log("🎯 Initialisation SSE pour match resolution...");

    // Création de la connexion SSE
    const eventSource = new EventSource("http://localhost:3001/api/events");
    eventSourceRef.current = eventSource;

    // Gestion des événements
    eventSource.onmessage = (event) => {
      try {
        const data: MatchResolutionEvent = JSON.parse(event.data);

        // Vérification que c'est bien un événement de résolution de match
        if (data.type !== "match_resolution") {
          return;
        }

        /*console.log(`🎯 [useMatchResolution] ===== ÉVÉNEMENT SSE REÇU =====`);
        console.log(`   Type: ${data.type}`);
        console.log(`   MatchId: ${data.data?.matchId}`);
        console.log(`   Refunds:`, data.data?.refunds);
        console.log(`   Payouts:`, data.data?.payouts);
        console.log(`   Données brutes:`, JSON.stringify(data, null, 2));
        console.log(`   ================================================`);
*/
        // 🛡️ Protection contre les événements dupliqués
        const eventKey = `${data.data?.matchId}-${data.type}-${Date.now()}`;
        if (processedEventsRef.current.has(eventKey)) {
          //console.log(`⚠️ [useMatchResolution] Événement déjà traité, ignoré`);
          return;
        }
        processedEventsRef.current.add(eventKey);

        // Filtrage des résultats pour l'utilisateur connecté
        const userResults = filterUserResults(
          data.data,
          userStats.userStats!.wallet
        );

        /*console.log(`🔍 [useMatchResolution] ===== FILTRAGE UTILISATEUR =====`);
        console.log(`   Wallet connecté: ${userStats.userStats!.wallet}`);
        console.log(`   Résultats trouvés: ${userResults.length}`);
*/
        if (userResults.length > 0) {
          /*console.log(
            `✅ [useMatchResolution] Résultats trouvés pour l'utilisateur:`,
            JSON.stringify(userResults, null, 2)
          );*/

          // Séparer les refunds et payouts
          const refunds = userResults.filter(
            (result) => result.payout === result.amount
          ); // Refund: payout = amount
          const payouts = userResults.filter(
            (result) => result.payout > result.amount
          ); // Payout: payout > amount

          /*console.log(
            `   Refunds: ${refunds.length}, Payouts: ${payouts.length}`
          );*/

          if (refunds.length > 0) {
            /*console.log(
              `💰 [useMatchResolution] Dispatch REFUND:`,
              JSON.stringify(refunds, null, 2)
            ); */
            dispatch(
              setUserMatchResolution({
                type: "refund",
                results: refunds,
              })
            );

            // 🆕 AJOUT : Déclencher les notifications pour les refunds
            refunds.forEach((result) => {
              /*console.log(
                `🔄 [useMatchResolution] Notification REFUND: ${result.amount.toFixed(
                  4
                )} SOL`
              );*/
              notifyRefundReceived(result.amount, result.transactionHash);
            });
          }

          if (payouts.length > 0) {
            /*console.log(
              `🏆 [useMatchResolution] Dispatch PAYOUT:`,
              JSON.stringify(payouts, null, 2)
            );*/
            dispatch(
              setUserMatchResolution({
                type: "payout",
                results: payouts,
              })
            );

            // 🆕 AJOUT : Déclencher les notifications pour les payouts
            payouts.forEach((result) => {
              /*console.log(
                `💰 [useMatchResolution] Notification PAYOUT: ${result.payout.toFixed(
                  4
                )} SOL`
              );*/
              notifyPayoutReceived(result.payout, result.transactionHash);
            });
          }
        } else {
          /*console.log(
            `ℹ️ [useMatchResolution] Aucun résultat trouvé pour l'utilisateur connecté`
          );*/
        }
      } catch (error) {
        console.error(
          "❌ [useMatchResolution] Erreur parsing événement SSE:",
          error
        );
      }
    };

    // Gestion des erreurs
    eventSource.onerror = (error) => {
      console.error("❌ Erreur SSE:", error);
    };

    // Cleanup function
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [
    userStats?.userStats?.wallet,
    dispatch,
    notifyPayoutReceived,
    notifyRefundReceived,
  ]);

  // Nettoyage du state lors de la déconnexion du wallet
  useEffect(() => {
    if (
      !userStats?.userStats?.wallet &&
      matchResolution.userResults.length > 0
    ) {
      //console.log("🔌 Déconnexion wallet, nettoyage des résultats de match");
      dispatch(clearResolution());
    }
  }, [
    userStats?.userStats?.wallet,
    matchResolution.userResults.length,
    dispatch,
  ]);

  return {
    results: matchResolution.userResults,
    isLoading: matchResolution.isProcessing,
    error: null, // Pas d'erreur dans le state actuel
  };
};

/**
 * Filtre les résultats de résolution de match pour l'utilisateur connecté
 */
function filterUserResults(
  event: MatchResolutionEvent["data"],
  userWallet: string
): MatchResolutionResult[] {
  const userResults: MatchResolutionResult[] = [];

  // Traitement des refunds
  if (event.refunds && event.refunds.length > 0) {
    //console.log(`   🔍 Traitement de ${event.refunds.length} refunds...`);

    event.refunds.forEach(
      (refund: {
        betId: string;
        userId: string;
        userWallet: string;
        amount: number;
        team: "red" | "blue";
        payout: number;
        transactionHash: string;
      }) => {
        // 🆕 CORRIGÉ : Vérification directe avec userWallet depuis le backend
        if (refund.userWallet === userWallet) {
          //console.log(`       ✅ MATCH ! Ajout du refund pour l'utilisateur`);
          userResults.push({
            betId: refund.betId,
            userId: refund.userId,
            amount: refund.amount,
            team: refund.team,
            payout: refund.payout, // Pour un refund, payout = amount (remboursement)
            transactionHash: refund.transactionHash,
            referrerRoyalty: 0, // Pas de referral pour un refund
          });
        } else {
          console.log(`       ❌  skip`);
        }
      }
    );
  }

  // Traitement des payouts
  if (event.payouts && event.payouts.length > 0) {
    //console.log(`   🔍 Traitement de ${event.payouts.length} payouts...`);

    event.payouts.forEach(
      (payout: {
        betId: string;
        userId: string;
        userWallet: string;
        amount: number;
        team: "red" | "blue";
        payout: number;
        transactionHash: string;
        referrerRoyalty?: number;
      }) => {
        /*console.log(
          `     🔍 Payout ${payout.betId}: userWallet=${payout.userWallet}, target=${userWallet}`
        );*/

        // 🆕 CORRIGÉ : Vérification directe avec userWallet depuis le backend
        if (payout.userWallet === userWallet) {
          //console.log(`       ✅ MATCH ! Ajout du payout pour l'utilisateur`);
          userResults.push({
            betId: payout.betId,
            userId: payout.userId,
            amount: payout.amount,
            team: payout.team,
            payout: payout.payout, // Montant gagné
            transactionHash: payout.transactionHash,
            referrerRoyalty: payout.referrerRoyalty || 0,
          });
        } else {
          console.log(`       ❌ Pas de match - skip`);
        }
      }
    );
  }

  return userResults;
}
