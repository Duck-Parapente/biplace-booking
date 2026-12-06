<template>
  <div>
    <p class="mb-4">
      Ton solde est la somme des Coins de tes réservations. Il est recalculé à la consultation du
      profil et à chaque passage du moteur d’attribution. Les Coins d’une réservation sortent du
      solde
      <strong>365 jours après sa date de début</strong>, à minuit, heure de Paris. Si tu annules
      avant la date du vol, les Coins de l’annulation sont pris en compte dès l’annulation.
    </p>
    <p class="mb-4">
      Les Coins d'une réservation sont calculés lorsque celle-ci est clôturée ou annulée.
    </p>
    <p class="mb-4">
      <strong>Pour une réservation avec vol</strong>, le nombre de Coins correspond au nombre
      d'heures écoulées entre l'attribution du matériel et 23:59 de la date du vol avec un minimum
      de 24 coins (un jour).<br />
      <strong>Pour une réservation annulée</strong>, le nombre de Coins correspond au nombre
      d'heures écoulées entre l'attribution du matériel et l'heure d'annulation.<br />
      <strong>Cas particulier :</strong> les formations et examens sont créditées de 24 coins par
      jour réservé quelque soit la date de la demande à condition de respecter ce
      <NuxtLink to="/faq#formation-examen-club" class="underline"> process</NuxtLink>. En cas
      d'annulation, aucun coin ne sera compté.
    </p>
    <p class="mb-4">Voici quelques exemples pour illustrer cela :</p>
    <div class="space-y-6">
      <div>
        <h5 class="font-semibold text-gray-900 mb-3">
          ✅ Cas 1 : Tu déposes une demande tôt (avant J-6) et clôtures ta réservation après le vol.
        </h5>
        <p class="mb-4">Si tu es le plus prioritaire, le matériel te sera attribué à J-6 20:00.</p>
        <div>
          <table class="w-full text-xs text-gray-600 table-fixed">
            <tbody>
              <tr class="h-5">
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-blue-600 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>

                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>

                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-blue-600 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>

                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>

                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-green-600 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-green-700 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
              </tr>
              <tr>
                <td class="text-center">10/01<br />Demande</td>
                <td class="text-center"></td>
                <td class="text-center">12/01<br />20:00<br />Attibution</td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center">18/01<br />Vol</td>
                <td class="text-center">19/01<br />Clôture</td>
              </tr>
              <tr>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center">4 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center"></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mt-3 p-3 bg-blue-50 rounded border border-blue-200">
          <p class="text-sm">
            <strong>Calcul :</strong> 4+24+24+24+24+24+24 heures entre attibution et la date du vol
            (23:59)<br /><strong>Coins ajoutés :</strong>
            148 Coins
          </p>
        </div>
      </div>

      <div>
        <h5 class="font-semibold text-gray-900 mb-3">
          ✅ Cas 2 : Tu obtiens une réservation tardivement (après J-6) et tu la clôtures après le
          vol
        </h5>
        <p class="mb-4">Ce cas peut se produire dans deux situations :</p>
        <ul class="list-disc pl-6 space-y-2">
          <li>Du matériel était disponible après J-6 et tu as déposé une demande opportuniste.</li>
          <li>
            Tu avais déposé une demande mais un autre pilote plus prioritaire a obtenu le matériel.
            Imaginons que tu es numéro 2 en file d'attente, le pilote a depuis annulé sa
            réservation. Le matériel t'a alors été attribué.
          </li>
        </ul>
        <div>
          <table class="w-full text-xs text-gray-600 table-fixed">
            <tbody>
              <tr class="h-5">
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-blue-600 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-green-600 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-green-700 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                </td>
              </tr>
              <tr>
                <td class="text-center"><br /></td>
                <td class="text-center"><br /></td>
                <td class="text-center"><br /></td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center">15/01<br />18:00<br />Demande et attribution</td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center">18/01<br />Vol</td>
                <td class="text-center">19/01<br />Clôture</td>
              </tr>
              <tr>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center">6 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center"></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mt-3 p-3 bg-blue-50 rounded border border-blue-200">
          <p class="text-sm">
            <strong>Calcul :</strong> 6+24+24+24 heures entre attribution et la date du vol
            (23:59)<br /><strong>Points ajoutés :</strong>
            78 Coins
          </p>
        </div>
      </div>

      <div>
        <h5 class="font-semibold text-gray-900 mb-3">⚠️ Cas 3 : Tu annules</h5>
        <p class="mb-4">
          Tu as déposé une demande et obtenu du matériel pour offrir un vol surprise à Tata Suzanne
          mais elle t'informe qu'à cause de ses problèmes de hanche, elle préfère regarder les
          autres voler en buvant des canons en terrasse à l'atterro.
        </p>
        <div>
          <table class="w-full text-xs text-gray-600 table-fixed">
            <tbody>
              <tr class="h-5">
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-blue-600 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>

                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-blue-600 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>

                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-red-600 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>

                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
                <td class="relative">
                  <div class="absolute inset-0 flex items-center justify-center">
                    <div
                      class="w-3 h-3 bg-gray-300 rounded-full border-2 border-white relative z-10"
                    ></div>
                  </div>
                  <div class="absolute inset-0 flex items-center">
                    <div class="w-full h-0.5 bg-blue-400"></div>
                  </div>
                </td>
              </tr>
              <tr>
                <td class="text-center">10/01<br />Demande</td>
                <td class="text-center"></td>
                <td class="text-center">12/01<br />20:00<br />Attibution</td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center">16/01<br />07:00<br />Annulation</td>
                <td class="text-center"></td>
                <td class="text-center"></td>
              </tr>
              <tr>
                <td class="text-center"></td>
                <td class="text-center"></td>
                <td class="text-center">4 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">24 Coins</td>
                <td class="text-center">7 Coins</td>
                <td class="text-center"></td>
                <td class="text-center"></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mt-3 p-3 bg-orange-50 rounded border border-orange-200">
          <p class="text-sm">
            <strong>Calcul :</strong> 4+24+24+24+7 heures entre attibution et l'annulation.<br /><strong
              >Points ajoutés :</strong
            >
            83 Coins
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
