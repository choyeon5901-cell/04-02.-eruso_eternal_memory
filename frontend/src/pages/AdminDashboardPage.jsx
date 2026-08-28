import React from 'react';
import QueryManagerComponent from '../components/QueryManagerComponent';
import WorkerControlComponent from '../components/WorkerControlComponent';

const AdminDashboardPage = () => {
  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">⚙️ 시스템 운영 및 관리 대시보드</h1>
      <p className="text-lg text-gray-600 mb-8 border-b pb-4">
        시스템의 핵심 기능(데이터 검색, 알림 발송)을 모니터링하고 등록/제어하는 페이지입니다.
      </p>

      {/* 1. 데이터 조회 관리 영역 */}
      <section className="mb-12 p-6 bg-white shadow-xl rounded-lg border border-gray-200">
        <h2 className="text-2xl font-semibold text-indigo-700 mb-4 flex items-center">
          🔍 데이터 조회 및 검색 관리 <span className="ml-3 text-sm text-gray-500">(Data Query API)</span>
        </h2>
        {/* 컴포넌트 삽입 */}
        <QueryManagerComponent />
      </section>

      {/* 2. 워커 제어 영역 */}
      <section className="mb-12 p-6 bg-white shadow-xl rounded-lg border border-gray-200">
        <h2 className="text-2xl font-semibold text-green-700 mb-4 flex items-center">
          🔔 자동 알림 워커 제어 <span className="ml-3 text-sm text-gray-500">(Notification Worker)</span>
        </h2>
        {/* 컴포넌트 삽입 */}
        <WorkerControlComponent />
      </section>

    </div>
  );