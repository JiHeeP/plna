import type { Metadata } from "next";
import { WidgetBoard } from "@/components/widget/widget-board";
import { WidgetDragBar } from "@/components/widget/widget-drag-bar";

// 폰 홈 화면에 "PLNA 위젯"이라는 별도 앱으로 추가되도록 위젯 전용 매니페스트를 쓴다.
// 루트 레이아웃의 /manifest.json(메인 앱)을 이 화면에서만 덮어쓴다.
export const metadata: Metadata = {
  title: "PLNA 위젯",
  manifest: "/widget.webmanifest",
  icons: {
    icon: "/icons/widget-192.png",
    apple: "/icons/widget-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PLNA 위젯",
  },
};

/**
 * 창 하나로 띄워 쓰는 위젯 화면.
 * 크롬의 "바로가기 만들기 → 창으로 열기"로 띄우면 바탕화면 위젯처럼 쓸 수 있고,
 * 폰에서는 크롬 메뉴의 "홈 화면에 추가"로 "PLNA 위젯" 앱 아이콘을 만들어 쓴다.
 * 데스크톱 위젯 앱(제목표시줄 없는 창)에서 열면 맨 위에 이동 손잡이가 붙는다.
 */
export default function WidgetPage() {
  // 루트 레이아웃이 하단 내비게이션 자리를 pb-20으로 비워 두는데,
  // 위젯 창에는 내비게이션이 없으므로 그 여백을 되돌린다.
  return (
    <div className="-mb-20 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] lg:-mb-8">
      <WidgetDragBar />
      <WidgetBoard />
    </div>
  );
}
