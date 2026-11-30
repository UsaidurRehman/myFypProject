// import React, { useState, useEffect, useRef } from 'react';
// import {
//     StyleSheet,
//     View,
//     Text,
//     TouchableOpacity,
//     Image,
//     SafeAreaView,
//     StatusBar,
//     Dimensions,
//     ActivityIndicator
// } from 'react-native';
// import { WebView } from 'react-native-webview';
// import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
// import AsyncStorage from '@react-native-async-storage/async-storage';
// import Geolocation from '@react-native-community/geolocation';
// import { SERVER_BASE, API_DASHBOARD } from '../../config';
// import NotificationHelper from '../Notification/NotificationHelper';

// const { width, height } = Dimensions.get('window');

// // Build the full-page Leaflet HTML with OSM tiles
// const getLeafletHTML = (lat, lng, workers, role) => {
//     const workersJson = JSON.stringify(workers || []);
//     const markerTitle = role === 'Worker' ? 'Your Service Location' : 'Your Location';
//     const markerPopup = role === 'Worker' ? 'Your Service Location<br><small>Drag to adjust</small>' : 'Your Location<br><small>Drag to adjust</small>';

//     return `
// <!DOCTYPE html>
// <html>
// <head>
//   <meta charset="utf-8" />
//   <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
//   <title>OSM Map</title>
//   <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
//   <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
//   <style>
//     * { margin: 0; padding: 0; box-sizing: border-box; }
//     html, body, #map { width: 100%; height: 100%; }
//   </style>
// </head>
// <body>
//   <div id="map"></div>
//   <script>
//     var map = L.map('map', { zoomControl: true, attributionControl: true })
//                .setView([${lat}, ${lng}], 15);

//     L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
//       maxZoom: 19,
//       attribution: '© OpenStreetMap contributors'
//     }).addTo(map);

//     // Primary User marker (blue, movable)
//     var userIcon = L.divIcon({
//       html: '<div style="background:#1E64D3;width:18px;height:18px;border-radius:50%;border:3px solid #FFF;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>',
//       iconSize: [18, 18],
//       iconAnchor: [9, 9],
//       className: ''
//     });

//     var userMarker = L.marker([${lat}, ${lng}], {
//       icon: userIcon,
//       draggable: true,
//       title: '${markerTitle}'
//     }).addTo(map).bindPopup('${markerPopup}');

//     // Notify RN whenever marker moves
//     function sendPosition(lat, lng) {
//       window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'position', lat: lat, lng: lng }));
//     }

//     userMarker.on('dragend', function(e) {
//       var pos = e.target.getLatLng();
//       sendPosition(pos.lat, pos.lng);
//     });

//     // Tap on map moves the marker
//     map.on('click', function(e) {
//       userMarker.setLatLng(e.latlng);
//       sendPosition(e.latlng.lat, e.latlng.lng);
//     });

//     // Worker markers (orange) - shown if array populated
//     var workers = ${workersJson};
//     var workerIcon = L.divIcon({
//       html: '<div style="background:#FF6B35;width:16px;height:16px;border-radius:50%;border:2px solid #FFF;box-shadow:0 2px 5px rgba(0,0,0,0.3);"></div>',
//       iconSize: [16, 16],
//       iconAnchor: [8, 8],
//       className: ''
//     });

//     workers.forEach(function(w) {
//       var wLat = parseFloat(w.latitude);
//       var wLng = parseFloat(w.longitude);
//       if (!isNaN(wLat) && !isNaN(wLng)) {
//         L.marker([wLat, wLng], { icon: workerIcon })
//           .addTo(map)
//           .bindPopup('<b>' + (w.name || 'Worker') + '</b><br>' + (w.role || 'Service Worker'));
//       }
//     });
//   </script>
// </body>
// </html>
// `;
// };

// const MapScreen = ({ navigation, route }) => {
//     const { latitude, longitude, workers = [], requireLocationSave, userRole: paramUserRole, workerId: paramWorkerId } = route.params || {};

//     const webViewRef = useRef(null);
//     const [userRole, setUserRole] = useState(paramUserRole || 'Client');
//     const [clientPosition, setClientPosition] = useState(
//         (latitude && longitude && !isNaN(parseFloat(latitude)))
//             ? { latitude: parseFloat(latitude), longitude: parseFloat(longitude) }
//             : null
//     );
//     const [isSaving, setIsSaving] = useState(false);
//     const [isLoadingLocation, setIsLoadingLocation] = useState(!clientPosition);
//     const [mapHtml, setMapHtml] = useState(null);

//     useEffect(() => {
//         const initializeMap = async () => {
//             // Determine active user role from params or storage
//             let activeRole = paramUserRole;
//             if (!activeRole) {
//                 activeRole = (await AsyncStorage.getItem('userRole')) || 'Client';
//             }
//             setUserRole(activeRole);

//             if (clientPosition) {
//                 setMapHtml(getLeafletHTML(clientPosition.latitude, clientPosition.longitude, workers, activeRole));
//                 setIsLoadingLocation(false);
//             } else {
//                 Geolocation.getCurrentPosition(
//                     (pos) => {
//                         const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
//                         setClientPosition(coords);
//                         setMapHtml(getLeafletHTML(coords.latitude, coords.longitude, workers, activeRole));
//                         setIsLoadingLocation(false);
//                     },
//                     () => {
//                         const fallback = { latitude: 33.6844, longitude: 73.0479 };
//                         setClientPosition(fallback);
//                         setMapHtml(getLeafletHTML(fallback.latitude, fallback.longitude, workers, activeRole));
//                         setIsLoadingLocation(false);
//                     },
//                     { enableHighAccuracy: false, timeout: 20000, maximumAge: 10000 }
//                 );
//             }
//         };

//         initializeMap();
//     }, []);

//     // Receive messages from the Leaflet WebView
//     const handleWebViewMessage = (event) => {
//         try {
//             const data = JSON.parse(event.nativeEvent.data);
//             if (data.type === 'position') {
//                 setClientPosition({ latitude: data.lat, longitude: data.lng });
//             }
//         } catch (e) {
//             console.warn('WebView message parse error:', e);
//         }
//     };

//     const saveLocation = async () => {
//         if (!clientPosition) return;
//         setIsSaving(true);

//         try {
//             const token = await AsyncStorage.getItem('userToken');
//             if (!token) {
//                 NotificationHelper.showError('Session expired. Please login again.');
//                 setIsSaving(false);
//                 return;
//             }

//             if (userRole === 'Worker') {
//                 const storedWorkerId = await AsyncStorage.getItem('workerId');
//                 const targetWorkerId = paramWorkerId || storedWorkerId;

//                 if (!targetWorkerId) {
//                     NotificationHelper.showError('Worker ID missing. Please log in again.');
//                     setIsSaving(false);
//                     return;
//                 }
//                 const endpoint = `${API_DASHBOARD}/UpdateWorkerLocation`;

//                 const payload = {
//                     workerId: parseInt(targetWorkerId, 10),
//                     latitude: parseFloat(clientPosition.latitude),
//                     longitude: parseFloat(clientPosition.longitude)
//                 };

//                 console.log("Sending Location Payload:", payload, "to Endpoint:", endpoint);

//                 // MUST be PUT method to match [HttpPut("UpdateWorkerLocation")]
//                 const response = await fetch(endpoint, {
//                     method: 'PUT',
//                     headers: {
//                         'Content-Type': 'application/json',
//                         'Authorization': `Bearer ${token}`
//                     },
//                     body: JSON.stringify(payload)
//                 });

//                 if (response.ok) {
//                     await AsyncStorage.setItem('workerLatitude', clientPosition.latitude.toString());
//                     await AsyncStorage.setItem('workerLongitude', clientPosition.longitude.toString());
//                     NotificationHelper.showSuccess('Worker location saved successfully!');

//                     if (requireLocationSave) {
//                         navigation.replace('WorkerDashboardScreen');
//                     } else {
//                         navigation.goBack();
//                     }
//                 } else {
//                     const errText = await response.text();
//                     console.error(`Update Location Failed [${response.status}]:`, errText);
//                     NotificationHelper.showError(`Failed (${response.status}): ${errText || 'Server error'}`);
//                 }
//             }
//         } catch (error) {
//             console.error('saveLocation error:', error);
//             NotificationHelper.showError('Network error while saving location.');
//         } finally {
//             setIsSaving(false);
//         }
//     };

//     if (isLoadingLocation || !mapHtml) {
//         return (
//             <SafeAreaView style={styles.loadingContainer}>
//                 <StatusBar barStyle="dark-content" backgroundColor="#F7F9FC" />
//                 <ActivityIndicator size="large" color="#1E64D3" />
//                 <Text style={styles.loadingText}>Detecting your location...</Text>
//             </SafeAreaView>
//         );
//     }

//     return (
//         <SafeAreaView style={styles.container}>
//             <StatusBar barStyle="dark-content" backgroundColor="#FFF" />

//             {/* Leaflet Map via WebView */}
//             <WebView
//                 ref={webViewRef}
//                 style={styles.map}
//                 source={{ html: mapHtml }}
//                 originWhitelist={['*']}
//                 onMessage={handleWebViewMessage}
//                 javaScriptEnabled={true}
//                 domStorageEnabled={true}
//                 mixedContentMode="always"
//                 startInLoadingState={true}
//                 renderLoading={() => (
//                     <View style={styles.webViewLoader}>
//                         <ActivityIndicator size="large" color="#1E64D3" />
//                     </View>
//                 )}
//             />

//             {/* Floating Header */}
//             <View style={styles.header}>
//                 <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
//                     <Icon name="arrow-left" size={24} color="#1A1C1E" />
//                 </TouchableOpacity>
//                 <View style={styles.headerTitleContainer}>
//                     <Text style={styles.headerTitle}>
//                         Set Your Work Location
//                     </Text>
//                     <Text style={styles.headerSubtitle}>
//                         {userRole === 'Worker' ? 'Pin your service location' : 'let the worker find you'}
//                     </Text>
//                 </View>
//             </View>

//             {/* Save Location Button Area */}
//             {clientPosition && (
//                 <View style={styles.saveBtnContainer}>
//                     <View style={styles.coordsChip}>
//                         <Icon name="crosshairs-gps" size={13} color="#1E64D3" />
//                         <Text style={styles.coordsText}>
//                             {clientPosition.latitude.toFixed(5)}, {clientPosition.longitude.toFixed(5)}
//                         </Text>
//                     </View>
//                     <TouchableOpacity style={styles.saveLocationBtn} onPress={saveLocation} disabled={isSaving}>
//                         {isSaving ? (
//                             <ActivityIndicator color="#FFF" />
//                         ) : (
//                             <>
//                                 <Icon name="content-save-check" size={20} color="#FFF" />
//                                 <Text style={styles.saveLocationBtnText}>Save Location</Text>
//                             </>
//                         )}
//                     </TouchableOpacity>
//                     <Text style={styles.hintText}>Tap the map or drag the blue dot to adjust</Text>
//                 </View>
//             )}
//         </SafeAreaView>
//     );
// };

// const styles = StyleSheet.create({
//     container: { flex: 1, backgroundColor: '#FFF' },
//     map: { flex: 1 },
//     loadingContainer: {
//         flex: 1,
//         backgroundColor: '#F7F9FC',
//         justifyContent: 'center',
//         alignItems: 'center',
//     },
//     loadingText: { fontSize: 15, color: '#5F6368', marginTop: 14 },
//     webViewLoader: {
//         position: 'absolute',
//         top: 0, left: 0, right: 0, bottom: 0,
//         justifyContent: 'center',
//         alignItems: 'center',
//         backgroundColor: '#F7F9FC',
//     },

//     // Floating header
//     header: {
//         position: 'absolute',
//         top: 20,
//         left: 16,
//         right: 16,
//         zIndex: 10,
//         flexDirection: 'row',
//         alignItems: 'center',
//         backgroundColor: '#FFF',
//         borderRadius: 16,
//         paddingHorizontal: 15,
//         paddingVertical: 10,
//         elevation: 6,
//         shadowColor: '#000',
//         shadowOffset: { width: 0, height: 3 },
//         shadowOpacity: 0.15,
//         shadowRadius: 6,
//     },
//     backBtn: { padding: 5, marginRight: 10 },
//     headerTitleContainer: { flex: 1 },
//     headerTitle: { fontSize: 16, fontWeight: 'bold', color: '#1A1C1E' },
//     headerSubtitle: { fontSize: 12, color: '#666' },

//     // Save button area at bottom
//     saveBtnContainer: {
//         position: 'absolute',
//         bottom: 0,
//         left: 0,
//         right: 0,
//         backgroundColor: '#FFF',
//         paddingHorizontal: 20,
//         paddingTop: 14,
//         paddingBottom: 20,
//         borderTopLeftRadius: 24,
//         borderTopRightRadius: 24,
//         elevation: 12,
//         shadowColor: '#000',
//         shadowOffset: { width: 0, height: -3 },
//         shadowOpacity: 0.1,
//         shadowRadius: 8,
//         alignItems: 'center',
//         gap: 10,
//     },
//     coordsChip: {
//         flexDirection: 'row',
//         alignItems: 'center',
//         backgroundColor: '#EEF4FF',
//         paddingVertical: 5,
//         paddingHorizontal: 12,
//         borderRadius: 20,
//         gap: 5,
//     },
//     coordsText: { fontSize: 12, color: '#1E64D3', fontWeight: '600' },
//     saveLocationBtn: {
//         width: '100%',
//         backgroundColor: '#00B14F',
//         borderRadius: 16,
//         paddingVertical: 15,
//         flexDirection: 'row',
//         alignItems: 'center',
//         justifyContent: 'center',
//         elevation: 4,
//         shadowColor: '#00B14F',
//         shadowOffset: { width: 0, height: 3 },
//         shadowOpacity: 0.3,
//         shadowRadius: 6,
//         gap: 10,
//     },
//     saveLocationBtnText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
//     hintText: { fontSize: 12, color: '#999', textAlign: 'center' },
// });

// export default MapScreen;

import React, { useState, useEffect, useRef } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    SafeAreaView,
    StatusBar,
    ActivityIndicator,
    Keyboard
} from 'react-native';
import { WebView } from 'react-native-webview';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Geolocation from '@react-native-community/geolocation';
import { API_DASHBOARD } from '../../config';
import NotificationHelper from '../Notification/NotificationHelper';

// Fallback map centre (Rawalpindi) used when the device has no GPS fix yet, so
// the user can always drag/tap a pin and finish signup.
const FALLBACK_CENTER = { latitude: 33.6844, longitude: 73.0479 };

const formatPhotonPlace = (feature, index) => {
    const coordinates = feature?.geometry?.coordinates;
    const longitude = Number(coordinates?.[0]);
    const latitude = Number(coordinates?.[1]);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    const properties = feature?.properties || {};
    const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
    const candidates = [
        properties.name,
        street,
        properties.district,
        properties.city,
        properties.state,
        properties.country,
    ];
    const parts = [];
    const seen = new Set();
    candidates.forEach((value) => {
        const label = typeof value === 'string' ? value.trim() : '';
        const normalized = label.toLowerCase();
        if (label && !seen.has(normalized)) {
            parts.push(label);
            seen.add(normalized);
        }
    });

    const title = parts[0] || properties.type || 'Place';
    const subtitle = parts.slice(1).join(', ');
    return {
        id: String(feature.id || `${latitude.toFixed(6)}-${longitude.toFixed(6)}-${index}`),
        title,
        subtitle,
        label: [title, subtitle].filter(Boolean).join(', '),
        latitude,
        longitude,
    };
};

// ─── Place search: Photon primary + Nominatim fallback ──────────────────────
// The Photon demo endpoint is frequently unreachable or rate-limited from some
// networks (the map tiles keep loading while search always fails), so every
// Photon failure — or an empty result list — is retried against Nominatim,
// the same free OSM service the app already uses for reverse geocoding.
const PHOTON_SEARCH_URL = 'https://photon.komoot.io/api';
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const PLACE_SEARCH_TIMEOUT_MS = 8000;

// fetch with its own timeout, chained to the caller's abort signal so a query
// change or unmount still cancels in-flight requests. An internal timeout is
// rethrown as a normal Error (provider failure -> try the fallback) instead of
// an AbortError, which callers treat as a user cancellation and swallow.
const fetchJsonWithTimeout = async (url, options = {}, timeoutMs = PLACE_SEARCH_TIMEOUT_MS) => {
    const controller = new AbortController();
    const externalSignal = options.signal;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
        if (externalSignal.aborted) controller.abort();
        else externalSignal.addEventListener('abort', onExternalAbort);
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, { ...options, signal: controller.signal });
        if (!response.ok) throw new Error(`Place search returned ${response.status}`);
        return await response.json();
    } catch (error) {
        if (error?.name === 'AbortError' && !(externalSignal && externalSignal.aborted)) {
            throw new Error('The place search request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
};

// A ~55 km box around the current map position. Nominatim uses it only to rank
// nearby results higher (no `bounded` flag), never to restrict the search.
const buildNominatimViewbox = (bias) => {
    const lat = Number(bias?.latitude);
    const lon = Number(bias?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const delta = 0.5;
    return `${(lon - delta).toFixed(4)},${(lat + delta).toFixed(4)},${(lon + delta).toFixed(4)},${(lat - delta).toFixed(4)}`;
};

const searchPhotonPlaces = async (query, bias, signal) => {
    const parameters = [`q=${encodeURIComponent(query)}`, 'limit=5', 'lang=en'];
    const biasLatitude = Number(bias?.latitude);
    const biasLongitude = Number(bias?.longitude);
    if (Number.isFinite(biasLatitude) && Number.isFinite(biasLongitude)) {
        parameters.push(`lat=${biasLatitude}`, `lon=${biasLongitude}`, 'zoom=12');
    }
    const payload = await fetchJsonWithTimeout(`${PHOTON_SEARCH_URL}/?${parameters.join('&')}`, {
        signal,
        headers: { Accept: 'application/json' },
    });
    return (Array.isArray(payload.features) ? payload.features : [])
        .map(formatPhotonPlace)
        .filter(Boolean)
        .slice(0, 5);
};

// Nominatim jsonv2 items: { place_id, lat, lon, display_name, name, ... }
const formatNominatimPlace = (item, index) => {
    const latitude = Number(item?.lat);
    const longitude = Number(item?.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    const displayName = typeof item?.display_name === 'string' ? item.display_name.trim() : '';
    if (!displayName) return null;
    const parts = displayName.split(',').map(part => part.trim()).filter(Boolean);
    const named = typeof item?.name === 'string' && item.name.trim();
    const title = named || parts[0] || 'Place';
    const subtitle = parts.filter(part => part && part !== title).join(', ');
    return {
        id: String(item?.place_id ?? `${latitude.toFixed(6)}-${longitude.toFixed(6)}-${index}`),
        title,
        subtitle,
        label: displayName,
        latitude,
        longitude,
    };
};

const searchNominatimPlaces = async (query, bias, signal) => {
    const parameters = [
        `q=${encodeURIComponent(query)}`,
        'format=jsonv2',
        'limit=5',
        'accept-language=en',
    ];
    const viewbox = buildNominatimViewbox(bias);
    if (viewbox) parameters.push(`viewbox=${viewbox}`);
    const payload = await fetchJsonWithTimeout(`${NOMINATIM_SEARCH_URL}?${parameters.join('&')}`, {
        signal,
        headers: {
            Accept: 'application/json',
            // Nominatim usage policy requires an identifying User-Agent.
            'User-Agent': 'MaidAndServantOnline/1.0',
        },
    });
    return (Array.isArray(payload) ? payload : [])
        .map(formatNominatimPlace)
        .filter(Boolean)
        .slice(0, 5);
};

// Build the full-page Leaflet HTML with OSM tiles
const getLeafletHTML = (lat, lng, workers, role) => {
    const workersJson = JSON.stringify(workers || []);
    const markerTitle = role === 'Worker' ? 'Your Service Location' : 'Your Location';
    const markerPopup = role === 'Worker' ? 'Your Service Location<br><small>Drag to adjust</small>' : 'Your Location<br><small>Drag to adjust</small>';

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>OSM Map</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body, #map { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: true, attributionControl: true })
               .setView([${lat}, ${lng}], 15);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors'
    }).addTo(map);

    // Primary User marker (blue, movable)
    var userIcon = L.divIcon({
      html: '<div style="background:#1E64D3;width:18px;height:18px;border-radius:50%;border:3px solid #FFF;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>',
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      className: ''
    });

    var userMarker = L.marker([${lat}, ${lng}], {
      icon: userIcon,
      draggable: true,
      title: '${markerTitle}'
    }).addTo(map).bindPopup('${markerPopup}');

    // Notify RN whenever marker moves
    function sendPosition(lat, lng) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'position', lat: lat, lng: lng }));
    }

    // Called from React Native after a place search result is selected.
    window.moveUserPinTo = function(lat, lng) {
      var point = L.latLng(lat, lng);
      userMarker.setLatLng(point);
      map.setView(point, 17, { animate: true });
      sendPosition(lat, lng);
    };

    userMarker.on('dragend', function(e) {
      var pos = e.target.getLatLng();
      sendPosition(pos.lat, pos.lng);
    });

    // Tap on map moves the marker
    map.on('click', function(e) {
      userMarker.setLatLng(e.latlng);
      sendPosition(e.latlng.lat, e.latlng.lng);
    });

    // Worker markers (orange) - shown if array populated
    var workers = ${workersJson};
    var workerIcon = L.divIcon({
      html: '<div style="background:#FF6B35;width:16px;height:16px;border-radius:50%;border:2px solid #FFF;box-shadow:0 2px 5px rgba(0,0,0,0.3);"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
      className: ''
    });

    workers.forEach(function(w) {
      var wLat = parseFloat(w.latitude);
      var wLng = parseFloat(w.longitude);
      if (!isNaN(wLat) && !isNaN(wLng)) {
        L.marker([wLat, wLng], { icon: workerIcon })
          .addTo(map)
          .bindPopup('<b>' + (w.name || 'Worker') + '</b><br>' + (w.role || 'Service Worker'));
      }
    });
  </script>
</body>
</html>
`;
};

const MapScreen = ({ navigation, route }) => {
    const {
        latitude,
        longitude,
        workers = [],
        requireLocationSave,
        userRole: paramUserRole,
        workerId: paramWorkerId,
        // NEW: signup mode — pick a pin, then hand it back to SignupScreen.
        pickLocationForSignup = false,
        signupDraft = null,
    } = route.params || {};

    const webViewRef = useRef(null);
    const [userRole, setUserRole] = useState(paramUserRole || 'Client');
    const [clientPosition, setClientPosition] = useState(
        (latitude && longitude && !isNaN(parseFloat(latitude)))
            ? { latitude: parseFloat(latitude), longitude: parseFloat(longitude) }
            : null
    );
    const [isSaving, setIsSaving] = useState(false);
    const [isLoadingLocation, setIsLoadingLocation] = useState(!clientPosition);
    const [mapHtml, setMapHtml] = useState(null);
    const [placeQuery, setPlaceQuery] = useState('');
    const [placeResults, setPlaceResults] = useState([]);
    const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
    const [placeSearchError, setPlaceSearchError] = useState('');
    const [placeProvider, setPlaceProvider] = useState('');

    const placeSearchRequestRef = useRef(0);
    const suppressNextSearchRef = useRef(false);
    const mapReadyRef = useRef(false);
    const pendingMapLocationRef = useRef(null);
    const searchPositionRef = useRef(clientPosition);
    searchPositionRef.current = clientPosition;

    useEffect(() => {
        const initializeMap = async () => {
            // Determine active user role from params or storage
            let activeRole = paramUserRole;
            if (!activeRole) {
                activeRole = (await AsyncStorage.getItem('userRole')) || 'Client';
            }
            setUserRole(activeRole);

            if (clientPosition) {
                setMapHtml(getLeafletHTML(clientPosition.latitude, clientPosition.longitude, workers, activeRole));
                setIsLoadingLocation(false);
            } else {
                Geolocation.getCurrentPosition(
                    (pos) => {
                        const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
                        setClientPosition(coords);
                        setMapHtml(getLeafletHTML(coords.latitude, coords.longitude, workers, activeRole));
                        setIsLoadingLocation(false);
                    },
                    () => {
                        // No GPS fix (or permission denied): still show the map so
                        // the user can drop the pin manually — mandatory location
                        // must never be a dead end.
                        const fallback = { ...FALLBACK_CENTER };
                        setClientPosition(fallback);
                        setMapHtml(getLeafletHTML(fallback.latitude, fallback.longitude, workers, activeRole));
                        setIsLoadingLocation(false);
                    },
                    { enableHighAccuracy: false, timeout: 20000, maximumAge: 10000 }
                );
            }
        };

        initializeMap();
    }, []);

    // Worldwide place search with a fallback chain: Photon → Nominatim (both
    // free OSM services). Debounced, result count kept low for fair use.
    useEffect(() => {
        const query = placeQuery.trim();
        const requestId = ++placeSearchRequestRef.current;

        if (suppressNextSearchRef.current === query) {
            suppressNextSearchRef.current = null;
            setPlaceResults([]);
            setPlaceSearchError('');
            setIsSearchingPlaces(false);
            return undefined;
        }
        suppressNextSearchRef.current = null;

        if (query.length < 2) {
            setPlaceResults([]);
            setPlaceSearchError('');
            setIsSearchingPlaces(false);
            return undefined;
        }

        setPlaceResults([]);
        setPlaceSearchError('');
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setIsSearchingPlaces(true);
            const bias = searchPositionRef.current;
            let places = [];
            let providerReached = false;
            let provider = '';
            try {
                // 1. Photon first (primary geocoder).
                try {
                    const photonPlaces = await searchPhotonPlaces(query, bias, controller.signal);
                    providerReached = true;
                    if (photonPlaces.length > 0) {
                        places = photonPlaces;
                        provider = 'Photon';
                    }
                } catch (error) {
                    // A genuine cancellation (query changed / unmounted) stops
                    // everything; any other failure falls through to Nominatim.
                    if (error?.name === 'AbortError') throw error;
                }

                // 2. Nominatim fallback — used when Photon failed AND when it
                //    answered but found nothing for this query.
                if (!controller.signal.aborted && places.length === 0) {
                    const nominatimPlaces = await searchNominatimPlaces(query, bias, controller.signal);
                    providerReached = true;
                    if (nominatimPlaces.length > 0) {
                        places = nominatimPlaces;
                        provider = 'OpenStreetMap';
                    }
                }

                if (requestId === placeSearchRequestRef.current) {
                    setPlaceResults(places);
                    setPlaceProvider(provider);
                    setPlaceSearchError(places.length > 0
                        ? ''
                        : providerReached
                            ? 'No matching places found.'
                            : 'Place search is unavailable right now. Check your internet connection and try again.');
                }
            } catch (error) {
                if (error?.name !== 'AbortError' && requestId === placeSearchRequestRef.current) {
                    setPlaceResults([]);
                    setPlaceProvider('');
                    setPlaceSearchError('Place search is unavailable right now. Check your internet connection and try again.');
                }
            } finally {
                if (requestId === placeSearchRequestRef.current) {
                    setIsSearchingPlaces(false);
                }
            }
        }, 1000);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [placeQuery]);

    // Receive messages from the Leaflet WebView
    const handleWebViewMessage = (event) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'position') {
                setClientPosition({ latitude: data.lat, longitude: data.lng });
            }
        } catch (e) {
            console.warn('WebView message parse error:', e);
        }
    };

    const moveMapPinTo = (coords) => {
        if (!mapReadyRef.current || !webViewRef.current) {
            pendingMapLocationRef.current = coords;
            return;
        }

        webViewRef.current.injectJavaScript(
            `window.moveUserPinTo(${coords.latitude}, ${coords.longitude}); true;`
        );
        pendingMapLocationRef.current = null;
    };

    const handleWebViewLoadEnd = () => {
        mapReadyRef.current = true;
        if (pendingMapLocationRef.current) {
            moveMapPinTo(pendingMapLocationRef.current);
        }
    };

    const handleSelectPlace = (place) => {
        const coords = { latitude: place.latitude, longitude: place.longitude };
        placeSearchRequestRef.current += 1;
        suppressNextSearchRef.current = place.label;
        setPlaceQuery(place.label);
        setPlaceResults([]);
        setPlaceSearchError('');
        setIsSearchingPlaces(false);
        setClientPosition(coords);
        Keyboard.dismiss();
        moveMapPinTo(coords);
    };

    const currentCoords = () => {
        if (!clientPosition) return null;
        const lat = parseFloat(clientPosition.latitude);
        const lng = parseFloat(clientPosition.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return { latitude: lat, longitude: lng };
    };

    const saveLocation = async () => {
        const coords = currentCoords();
        if (!coords) return;

        // ─── MODE 1: SIGNUP PICKER (NEW) ──────────────────────────────────────
        // No API call and no token here — the account does not exist yet.
        // We just hand the pin (plus the form snapshot) back to SignupScreen,
        // which is the screen that owns the signup API call.
        if (pickLocationForSignup) {
            navigation.navigate('Signup', {
                ...(signupDraft || {}),
                signupDraft,
                signupLocation: {
                    latitude: coords.latitude,
                    longitude: coords.longitude,
                    pickedAt: Date.now(),
                },
            });
            return;
        }
        // ──────────────────────────────────────────────────────────────────────

        setIsSaving(true);

        try {
            const token = await AsyncStorage.getItem('userToken');
            if (!token) {
                NotificationHelper.showError('Session expired. Please login again.');
                setIsSaving(false);
                return;
            }

            if (userRole === 'Worker') {
                const storedWorkerId = await AsyncStorage.getItem('workerId');
                const targetWorkerId = paramWorkerId || storedWorkerId;

                if (!targetWorkerId) {
                    NotificationHelper.showError('Worker ID missing. Please log in again.');
                    setIsSaving(false);
                    return;
                }
                const endpoint = `${API_DASHBOARD}/UpdateWorkerLocation`;

                const payload = {
                    workerId: parseInt(targetWorkerId, 10),
                    latitude: coords.latitude,
                    longitude: coords.longitude
                };

                console.log("Sending Location Payload:", payload, "to Endpoint:", endpoint);

                // MUST be PUT method to match [HttpPut("UpdateWorkerLocation")]
                const response = await fetch(endpoint, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify(payload)
                });

                if (response.ok) {
                    await AsyncStorage.setItem('workerLatitude', coords.latitude.toString());
                    await AsyncStorage.setItem('workerLongitude', coords.longitude.toString());
                    NotificationHelper.showSuccess('Worker location saved successfully!');

                    if (requireLocationSave) {
                        navigation.replace('WorkerDashboardScreen');
                    } else {
                        navigation.goBack();
                    }
                } else {
                    const errText = await response.text();
                    console.error(`Update Location Failed [${response.status}]:`, errText);
                    NotificationHelper.showError(`Failed (${response.status}): ${errText || 'Server error'}`);
                }
            } else {
                // ─── CLIENT BRANCH (FIXED) ───────────────────────────────────
                // Previously only the Worker branch existed, so a Client tapping
                // "Save Location" silently did nothing and stayed stuck here.
                const storedClientId = await AsyncStorage.getItem('clientId');

                if (!storedClientId) {
                    NotificationHelper.showError('Client ID missing. Please log in again.');
                    setIsSaving(false);
                    return;
                }

                const endpoint = `${API_DASHBOARD}/update-location`;

                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        ClientId: parseInt(storedClientId, 10),
                        Latitude: coords.latitude,
                        Longitude: coords.longitude
                    })
                });

                if (response.ok) {
                    await AsyncStorage.setItem('clientLatitude', coords.latitude.toString());
                    await AsyncStorage.setItem('clientLongitude', coords.longitude.toString());
                    await AsyncStorage.multiRemove(['clientCity', 'clientCityCoordinates']);
                    NotificationHelper.showSuccess('Your location has been saved!');

                    if (requireLocationSave) {
                        navigation.replace('FindServiceScreen');
                    } else {
                        navigation.goBack();
                    }
                } else {
                    const errText = await response.text();
                    console.error(`Update Location Failed [${response.status}]:`, errText);
                    NotificationHelper.showError(`Failed (${response.status}): ${errText || 'Server error'}`);
                }
            }
        } catch (error) {
            console.error('saveLocation error:', error);
            NotificationHelper.showError('Network error while saving location.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoadingLocation || !mapHtml) {
        return (
            <SafeAreaView style={styles.loadingContainer}>
                <StatusBar barStyle="dark-content" backgroundColor="#F7F9FC" />
                <ActivityIndicator size="large" color="#1E64D3" />
                <Text style={styles.loadingText}>Detecting your location...</Text>
            </SafeAreaView>
        );
    }

    // Text that adapts to the mode the screen was opened in
    const headerTitle = pickLocationForSignup
        ? (userRole === 'Worker' ? 'Set Your Work Location' : 'Set Your Location')
        : 'Set Your Work Location';

    const headerSubtitle = pickLocationForSignup
        ? (userRole === 'Worker'
            ? 'Pin the area where you provide service'
            : 'Pin the area where you need service')
        : (userRole === 'Worker' ? 'Pin your service location' : 'let the worker find you');

    const saveLabel = pickLocationForSignup ? 'Confirm Location' : 'Save Location';

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFF" />

            {/* Leaflet Map via WebView */}
            <WebView
                ref={webViewRef}
                style={styles.map}
                source={{ html: mapHtml }}
                originWhitelist={['*']}
                onMessage={handleWebViewMessage}
                onLoadEnd={handleWebViewLoadEnd}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                mixedContentMode="always"
                startInLoadingState={true}
                renderLoading={() => (
                    <View style={styles.webViewLoader}>
                        <ActivityIndicator size="large" color="#1E64D3" />
                    </View>
                )}
            />

            {/* Floating Header */}
            <View style={styles.header}>
                <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                    <Icon name="arrow-left" size={24} color="#1A1C1E" />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle}>
                        {headerTitle}
                    </Text>
                    <Text style={styles.headerSubtitle}>
                        {headerSubtitle}
                    </Text>
                </View>
            </View>

            {/* Worldwide place search shared by client and worker map flows */}
            <View style={styles.placeSearchOverlay}>
                <View style={styles.placeSearchCard}>
                    <View style={styles.placeSearchInputRow}>
                        <Icon name="magnify" size={21} color="#64748B" />
                        <TextInput
                            value={placeQuery}
                            onChangeText={setPlaceQuery}
                            placeholder="Search a place or address"
                            placeholderTextColor="#94A3B8"
                            style={styles.placeSearchInput}
                            autoCorrect={false}
                            returnKeyType="search"
                            onSubmitEditing={Keyboard.dismiss}
                            accessibilityLabel="Search places worldwide"
                        />
                        {isSearchingPlaces ? (
                            <ActivityIndicator size="small" color="#1E64D3" />
                        ) : placeQuery ? (
                            <TouchableOpacity
                                onPress={() => {
                                    suppressNextSearchRef.current = null;
                                    setPlaceQuery('');
                                    setPlaceResults([]);
                                    setPlaceSearchError('');
                                    Keyboard.dismiss();
                                }}
                                style={styles.clearSearchButton}
                                accessibilityLabel="Clear place search"
                            >
                                <Icon name="close-circle" size={19} color="#94A3B8" />
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    {placeQuery.trim().length > 0 && placeQuery.trim().length < 2 ? (
                        <Text style={styles.placeSearchHint}>Type at least 2 characters to search.</Text>
                    ) : null}
                    {placeSearchError ? (
                        <Text style={styles.placeSearchMessage}>{placeSearchError}</Text>
                    ) : null}

                    {placeResults.length > 0 && (
                        <View style={styles.placeResults}>
                            {placeResults.map((place, index) => (
                                <TouchableOpacity
                                    key={place.id}
                                    style={[
                                        styles.placeResultRow,
                                        index === 0 && styles.placeResultRowFirst,
                                    ]}
                                    onPress={() => handleSelectPlace(place)}
                                    activeOpacity={0.8}
                                >
                                    <Icon name="map-marker-outline" size={20} color="#64748B" />
                                    <View style={styles.placeResultText}>
                                        <Text style={styles.placeResultTitle} numberOfLines={1}>{place.title}</Text>
                                        {place.subtitle ? (
                                            <Text style={styles.placeResultSubtitle} numberOfLines={2}>{place.subtitle}</Text>
                                        ) : null}
                                    </View>
                                </TouchableOpacity>
                            ))}
                            <Text style={styles.placeAttribution}>Search: {placeProvider || 'Photon'} · Map data: OpenStreetMap contributors</Text>
                        </View>
                    )}
                </View>
            </View>

            {/* Save Location Button Area */}
            {clientPosition && (
                <View style={styles.saveBtnContainer}>
                    <View style={styles.coordsChip}>
                        <Icon name="crosshairs-gps" size={13} color="#1E64D3" />
                        <Text style={styles.coordsText}>
                            {clientPosition.latitude.toFixed(5)}, {clientPosition.longitude.toFixed(5)}
                        </Text>
                    </View>
                    <TouchableOpacity style={styles.saveLocationBtn} onPress={saveLocation} disabled={isSaving}>
                        {isSaving ? (
                            <ActivityIndicator color="#FFF" />
                        ) : (
                            <>
                                <Icon name={pickLocationForSignup ? "map-marker-check" : "content-save-check"} size={20} color="#FFF" />
                                <Text style={styles.saveLocationBtnText}>{saveLabel}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                    <Text style={styles.hintText}>Tap the map or drag the blue dot to adjust</Text>
                </View>
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFF' },
    map: { flex: 1 },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#F7F9FC',
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: { fontSize: 15, color: '#5F6368', marginTop: 14 },
    webViewLoader: {
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F7F9FC',
    },

    // Floating header
    header: {
        position: 'absolute',
        top: 20,
        left: 16,
        right: 16,
        zIndex: 10,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF',
        borderRadius: 16,
        paddingHorizontal: 15,
        paddingVertical: 10,
        elevation: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.15,
        shadowRadius: 6,
    },
    backBtn: { padding: 5, marginRight: 10 },
    headerTitleContainer: { flex: 1 },
    headerTitle: { fontSize: 16, fontWeight: 'bold', color: '#1A1C1E' },
    headerSubtitle: { fontSize: 12, color: '#666' },

    placeSearchOverlay: {
        position: 'absolute',
        top: 96,
        left: 16,
        right: 16,
        zIndex: 20,
        elevation: 20,
    },
    placeSearchCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 15,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 12,
        paddingVertical: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 8,
    },
    placeSearchInputRow: {
        minHeight: 42,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
    },
    placeSearchInput: {
        flex: 1,
        minWidth: 0,
        color: '#1A1C1E',
        fontSize: 14,
        paddingVertical: 7,
    },
    clearSearchButton: { padding: 3 },
    placeSearchHint: { color: '#64748B', fontSize: 11.5, paddingTop: 3, paddingBottom: 4 },
    placeSearchMessage: { color: '#64748B', fontSize: 12, paddingTop: 4, paddingBottom: 3 },
    placeResults: {
        borderTopWidth: 1,
        borderTopColor: '#EEF2F7',
        marginTop: 5,
        paddingTop: 2,
    },
    placeResultRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 9,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    placeResultRowFirst: { borderTopWidth: 0 },
    placeResultText: { flex: 1, minWidth: 0, marginLeft: 9 },
    placeResultTitle: { color: '#1E293B', fontSize: 13, fontWeight: '700' },
    placeResultSubtitle: { color: '#64748B', fontSize: 11.5, marginTop: 2 },
    placeAttribution: { color: '#94A3B8', fontSize: 9.5, paddingTop: 4, paddingBottom: 2 },

    // Save button area at bottom
    saveBtnContainer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#FFF',
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 20,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        elevation: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        alignItems: 'center',
        gap: 10,
    },
    coordsChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EEF4FF',
        paddingVertical: 5,
        paddingHorizontal: 12,
        borderRadius: 20,
        gap: 5,
    },
    coordsText: { fontSize: 12, color: '#1E64D3', fontWeight: '600' },
    saveLocationBtn: {
        width: '100%',
        backgroundColor: '#00B14F',
        borderRadius: 16,
        paddingVertical: 15,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 4,
        shadowColor: '#00B14F',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        gap: 10,
    },
    saveLocationBtnText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
    hintText: { fontSize: 12, color: '#999', textAlign: 'center' },
});

export default MapScreen;
