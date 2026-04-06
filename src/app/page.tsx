"use client";

import { useMemo, useRef, useState } from "react";

type CategoryKey = "hobbies" | "travelDestinations" | "idealType" | "bucketList";

type Profile = Record<CategoryKey, string[]>;
type CategoryWeights = Record<CategoryKey, number>;
type MatchMode = "jaccard" | "weighted-jaccard";

type PeerMatch = {
  id: string;
  name: string;
  score: number;
  matchedKeywords: string[];
  seenAt: string;
};

type BLEScanHandle = { stop: () => void };

type BLEDeviceLike = {
  id: string;
  name?: string | null;
};

type BluetoothWithScan = {
  requestLEScan?: (options: {
    keepRepeatedDevices?: boolean;
    acceptAllAdvertisements?: boolean;
  }) => Promise<BLEScanHandle>;
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    optionalServices?: string[];
  }) => Promise<unknown>;
  addEventListener: (type: string, listener: EventListener) => void;
};

type BluetoothAdvertisingEventLike = Event & {
  device: BLEDeviceLike;
  serviceData: Map<string, DataView>;
};

const STORAGE_KEY = "feeling1-profile-v1";
const MIN_ALERT_SCORE = 50;
const BLE_SERVICE_UUID = "12345678-1234-5678-1234-56789abcdef0";

const CATEGORY_META: { key: CategoryKey; label: string; placeholder: string }[] = [
  { key: "hobbies", label: "취미", placeholder: "예: 등산, 독서, 러닝" },
  { key: "travelDestinations", label: "가고 싶은 곳", placeholder: "예: 제주도, 삿포로, 바르셀로나" },
  { key: "idealType", label: "이상형", placeholder: "예: 유머러스함, 배려심, 대화 잘함" },
  { key: "bucketList", label: "하고 싶은 것", placeholder: "예: 스카이다이빙, 세계일주, 창업" },
];

const createEmptyProfile = (): Profile => ({
  hobbies: [],
  travelDestinations: [],
  idealType: [],
  bucketList: [],
});

const DEFAULT_WEIGHTS: CategoryWeights = {
  hobbies: 1,
  travelDestinations: 1,
  idealType: 1,
  bucketList: 1,
};

const parseKeywordInput = (value: string): string[] => {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .filter((item, index, arr) => arr.indexOf(item) === index);
};

const computeMatch = (mine: Profile, theirs: Profile): Omit<PeerMatch, "id" | "name" | "seenAt"> => {
  const mySet = new Set(Object.values(mine).flat());
  const theirSet = new Set(Object.values(theirs).flat());

  const intersection = new Set([...mySet].filter((item) => theirSet.has(item)));
  const union = new Set([...mySet, ...theirSet]);

  const score = union.size === 0 ? 0 : Number(((intersection.size / union.size) * 100).toFixed(1));

  return {
    score,
    matchedKeywords: [...intersection],
  };
};

const computeWeightedMatch = (
  mine: Profile,
  theirs: Profile,
  weights: CategoryWeights,
): Omit<PeerMatch, "id" | "name" | "seenAt"> => {
  let weightedScoreSum = 0;
  let totalWeight = 0;

  for (const category of CATEGORY_META) {
    const key = category.key;
    const mySet = new Set(mine[key]);
    const theirSet = new Set(theirs[key]);
    const intersection = new Set([...mySet].filter((item) => theirSet.has(item)));
    const union = new Set([...mySet, ...theirSet]);
    const categoryScore = union.size === 0 ? 0 : intersection.size / union.size;
    weightedScoreSum += categoryScore * weights[key];
    totalWeight += weights[key];
  }

  const normalizedScore = totalWeight === 0 ? 0 : (weightedScoreSum / totalWeight) * 100;
  const base = computeMatch(mine, theirs);

  return {
    score: Number(normalizedScore.toFixed(1)),
    matchedKeywords: base.matchedKeywords,
  };
};

const serializeProfileForBroadcast = (profile: Profile): string => JSON.stringify(profile);

const deserializePeerPayload = (payload: string): Profile | null => {
  try {
    const parsed = JSON.parse(payload) as Partial<Profile>;
    const normalized: Profile = createEmptyProfile();

    for (const category of CATEGORY_META) {
      const list = parsed[category.key];
      if (!Array.isArray(list)) {
        return null;
      }
      normalized[category.key] = list
        .map((item) => String(item).trim().toLowerCase())
        .filter(Boolean)
        .filter((item, index, arr) => arr.indexOf(item) === index);
    }

    return normalized;
  } catch {
    return null;
  }
};

const getBluetooth = (): BluetoothWithScan | null => {
  if (typeof navigator === "undefined") {
    return null;
  }
  const nav = navigator as Navigator & { bluetooth?: BluetoothWithScan };
  return nav.bluetooth ?? null;
};

const getBluetoothUnavailableReason = (): string => {
  if (typeof window === "undefined") {
    return "브라우저 환경이 아닙니다.";
  }
  if (!window.isSecureContext) {
    return "Web Bluetooth는 HTTPS(또는 localhost)에서만 동작합니다.";
  }
  const ua = window.navigator.userAgent.toLowerCase();
  const chromiumLike =
    ua.includes("chrome") || ua.includes("edg") || ua.includes("brave") || ua.includes("chromium");
  if (!chromiumLike) {
    return "Chrome/Edge 등 Chromium 계열 브라우저에서 실행해 주세요.";
  }
  return "현재 브라우저/웹뷰에서 Web Bluetooth API가 비활성화되어 있습니다. 시스템 브라우저에서 열어주세요.";
};

const loadProfileFromStorage = (): Profile => {
  if (typeof window === "undefined") {
    return createEmptyProfile();
  }
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    return createEmptyProfile();
  }
  return deserializePeerPayload(saved) ?? createEmptyProfile();
};

export default function Home() {
  const [profile, setProfile] = useState<Profile>(() => loadProfileFromStorage());
  const [draft, setDraft] = useState<Record<CategoryKey, string>>(() => {
    const initial = loadProfileFromStorage();
    return {
      hobbies: initial.hobbies.join(", "),
      travelDestinations: initial.travelDestinations.join(", "),
      idealType: initial.idealType.join(", "),
      bucketList: initial.bucketList.join(", "),
    };
  });
  const [statusMessage, setStatusMessage] = useState(() => {
    const initial = loadProfileFromStorage();
    return Object.values(initial).flat().length > 0
      ? "로컬 스토리지에서 프로필을 불러왔습니다."
      : "로컬 프로필을 먼저 입력해 주세요.";
  });
  const [isScanning, setIsScanning] = useState(false);
  const [peers, setPeers] = useState<PeerMatch[]>([]);
  const [manualPeerJson, setManualPeerJson] = useState("");
  const [matchMode, setMatchMode] = useState<MatchMode>("jaccard");
  const [weights, setWeights] = useState<CategoryWeights>(DEFAULT_WEIGHTS);
  const scanRef = useRef<BLEScanHandle | null>(null);

  const totalKeywordCount = useMemo(() => Object.values(profile).flat().length, [profile]);

  const scanSupported = useMemo(() => {
    const bluetooth = getBluetooth();
    return Boolean(bluetooth && "requestLEScan" in bluetooth);
  }, []);

  const saveProfile = () => {
    const next: Profile = {
      hobbies: parseKeywordInput(draft.hobbies),
      travelDestinations: parseKeywordInput(draft.travelDestinations),
      idealType: parseKeywordInput(draft.idealType),
      bucketList: parseKeywordInput(draft.bucketList),
    };
    setProfile(next);
    localStorage.setItem(STORAGE_KEY, serializeProfileForBroadcast(next));
    setStatusMessage("프로필을 저장했습니다. 이제 스캔을 시작할 수 있습니다.");
  };

  const requestNotificationPermission = async () => {
    if (!("Notification" in window)) {
      setStatusMessage("이 브라우저는 Notification API를 지원하지 않습니다.");
      return;
    }
    const result = await Notification.requestPermission();
    setStatusMessage(`알림 권한 상태: ${result}`);
  };

  const upsertPeerMatch = (peerId: string, peerName: string, peerProfile: Profile) => {
    const match =
      matchMode === "weighted-jaccard"
        ? computeWeightedMatch(profile, peerProfile, weights)
        : computeMatch(profile, peerProfile);

    const nextPeer: PeerMatch = {
      id: peerId,
      name: peerName || "Unknown device",
      score: match.score,
      matchedKeywords: match.matchedKeywords,
      seenAt: new Date().toLocaleTimeString(),
    };

    setPeers((prev) => {
      const withoutCurrent = prev.filter((peer) => peer.id !== peerId);
      return [nextPeer, ...withoutCurrent].sort((a, b) => b.score - a.score);
    });

    if (nextPeer.score >= MIN_ALERT_SCORE && Notification.permission === "granted") {
      new Notification("매칭 후보 발견!", {
        body: `${nextPeer.name}님과 ${nextPeer.score}% 일치합니다.`,
      });
    }
  };

  const requestBluetoothPermission = async () => {
    const bluetooth = getBluetooth();
    if (!bluetooth) {
      setStatusMessage(`Bluetooth 사용 불가: ${getBluetoothUnavailableReason()}`);
      return;
    }

    try {
      await bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [BLE_SERVICE_UUID],
      });
      setStatusMessage("블루투스 접근 권한이 승인되었습니다.");
    } catch (error) {
      const message = (error as Error).message;
      if (message.toLowerCase().includes("user cancelled") || message.toLowerCase().includes("chooser")) {
        setStatusMessage("블루투스 기기 선택이 취소되었습니다. 다시 시도해 주세요.");
        return;
      }
      setStatusMessage(`블루투스 권한 요청 실패: ${message}`);
    }
  };

  const startScan = async () => {
    if (!scanSupported) {
      setStatusMessage("이 환경에서는 BLE 스캔(requestLEScan)을 사용할 수 없습니다.");
      return;
    }
    if (totalKeywordCount === 0) {
      setStatusMessage("먼저 키워드를 저장한 뒤 스캔을 시작해 주세요.");
      return;
    }

    try {
      const bluetooth = getBluetooth();
      if (!bluetooth) {
        setStatusMessage("이 브라우저는 Web Bluetooth API를 지원하지 않습니다.");
        return;
      }
      const handleAdvertisement = (event: BluetoothAdvertisingEventLike) => {
        const serviceData = event.serviceData.get(BLE_SERVICE_UUID);
        if (!serviceData) return;

        const payload = new TextDecoder().decode(serviceData.buffer);
        const peerProfile = deserializePeerPayload(payload);
        if (!peerProfile) return;

        upsertPeerMatch(event.device.id, event.device.name ?? "Nearby device", peerProfile);
      };

      // `requestLEScan` is experimental, available in Chromium-based browsers only.
      const scanHandle = await bluetooth.requestLEScan?.({
        keepRepeatedDevices: true,
        acceptAllAdvertisements: true,
      });
      if (!scanHandle) {
        setStatusMessage("브라우저에서 requestLEScan을 지원하지 않습니다.");
        return;
      }
      scanRef.current = scanHandle;
      bluetooth.addEventListener("advertisementreceived", handleAdvertisement as EventListener);
      setIsScanning(true);
      setStatusMessage("스캔 중입니다. 주변 광고 데이터에서 프로필을 탐색합니다.");
    } catch (error) {
      setStatusMessage(`스캔 시작 실패: ${(error as Error).message}`);
    }
  };

  const stopScan = () => {
    scanRef.current?.stop();
    scanRef.current = null;
    setIsScanning(false);
    setStatusMessage("스캔을 중지했습니다.");
  };

  const testWithManualPayload = () => {
    const peer = deserializePeerPayload(manualPeerJson);
    if (!peer) {
      setStatusMessage("수동 JSON 포맷이 올바르지 않습니다.");
      return;
    }

    upsertPeerMatch(`manual-${Date.now()}`, "Manual Test User", peer);
    setStatusMessage("수동 데이터로 매칭 테스트를 완료했습니다.");
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 sm:max-w-lg">
      <header className="rounded-2xl bg-slate-900 p-4 text-white">
        <h1 className="text-xl font-bold">Feeling1 P2P 매칭</h1>
        <p className="mt-1 text-sm text-slate-200">
          Web Bluetooth + 자카드 유사도로 근처 사용자와 성향 매칭
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-base font-semibold">내 성향 키워드</h2>
        <div className="space-y-3">
          {CATEGORY_META.map((category) => (
            <label key={category.key} className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">{category.label}</span>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 p-2 text-sm focus:border-slate-500 focus:outline-none"
                placeholder={category.placeholder}
                value={draft[category.key]}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    [category.key]: event.target.value,
                  }))
                }
              />
            </label>
          ))}
        </div>
        <button
          onClick={saveProfile}
          className="mt-3 w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          로컬 저장
        </button>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-base font-semibold">권한 및 블루투스 제어</h2>
        <p className="mb-3 text-xs text-slate-500">
          Web Bluetooth는 HTTPS + Chromium 계열 브라우저에서만 동작합니다.
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            onClick={requestBluetoothPermission}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Bluetooth 권한 요청
          </button>
          <button
            onClick={requestNotificationPermission}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            알림 권한 요청
          </button>
          <button
            onClick={startScan}
            disabled={!scanSupported || isScanning}
            className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            주변 스캔 시작
          </button>
          <button
            onClick={stopScan}
            disabled={!isScanning}
            className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            스캔 중지
          </button>
        </div>
        <p className="mt-3 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{statusMessage}</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-base font-semibold">매칭 결과</h2>
        <p className="mb-2 text-xs text-slate-500">
          현재 모드: {matchMode === "jaccard" ? "기본 자카드" : "가중치 자카드 V2"}
        </p>
        {peers.length === 0 ? (
          <p className="text-sm text-slate-500">아직 감지된 사용자가 없습니다.</p>
        ) : (
          <ul className="space-y-2">
            {peers.map((peer) => (
              <li key={peer.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-800">{peer.name}</p>
                  <span className="rounded-full bg-slate-900 px-2 py-1 text-xs font-bold text-white">
                    {peer.score}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">최근 감지: {peer.seenAt}</p>
                <p className="mt-2 text-xs text-slate-600">
                  공통 키워드: {peer.matchedKeywords.length > 0 ? peer.matchedKeywords.join(", ") : "없음"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-base font-semibold">매칭 설정</h2>
        <label className="mb-3 block text-sm">
          <span className="mb-1 block font-medium text-slate-700">알고리즘</span>
          <select
            className="w-full rounded-lg border border-slate-300 p-2 text-sm"
            value={matchMode}
            onChange={(event) => setMatchMode(event.target.value as MatchMode)}
          >
            <option value="jaccard">기본 자카드</option>
            <option value="weighted-jaccard">가중치 자카드 V2</option>
          </select>
        </label>

        <div className="space-y-2">
          {CATEGORY_META.map((category) => (
            <label key={category.key} className="block">
              <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                <span>{category.label}</span>
                <span>가중치: {weights[category.key].toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={0.5}
                value={weights[category.key]}
                onChange={(event) =>
                  setWeights((prev) => ({
                    ...prev,
                    [category.key]: Number(event.target.value),
                  }))
                }
                className="w-full"
              />
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold">수동 매칭 테스트(JSON)</h2>
        <textarea
          rows={4}
          className="w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-slate-500 focus:outline-none"
          placeholder='{"hobbies":["독서"],"travelDestinations":["제주도"],"idealType":["배려심"],"bucketList":["창업"]}'
          value={manualPeerJson}
          onChange={(event) => setManualPeerJson(event.target.value)}
        />
        <button
          onClick={testWithManualPayload}
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50"
        >
          수동 데이터로 매칭 계산
        </button>
      </section>
    </main>
  );
}
