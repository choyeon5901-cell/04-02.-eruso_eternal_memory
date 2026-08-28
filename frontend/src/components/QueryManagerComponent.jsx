import React, { useState } from 'react';
// 실제 API 호출 로직은 여기에 구현됩니다.
const QueryManagerComponent = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSearch = async () => {
    if (!searchTerm || !startDate) {
      alert("검색어와 시작 날짜는 필수 입력입니다.");
      return;
    }
    setLoading(true);
    // 🚨 실제로는 fetch('/api/query-data', ...) 와 같이 API를 호출합니다.
    await new Promise(resolve => setTimeout(resolve, 1000)); // 로딩 시뮬레이션
    
    const mockResults = {
        total: Math.floor(Math.random() * 50) + 10,
        records: [
            { id: 1, title: "2023년 가을 가족 추억", date: '2023-10-15', relevance: '높음' },
            { id: 2, title: "대학 시절 동기 모임 영상", date: '2018-05-20', relevance: '중간' }
        ]
    };

    setResults(mockResults);
    setLoading(false);
  };

  return (
    <div>
      {/* 검색 필터 */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 p-4 border rounded-lg bg-gray-50">
        <div>
          <label className="block text-sm font-medium text-gray-700">검색 키워드 (필수)</label>
          <input 
            type="text" 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">시작 날짜 (필수)</label>
          <input 
            type="date" 
            value={startDate} 
            onChange={(e) => setStartDate(e.target.value)} 
            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
         <div>
          <label className="block text-sm font-medium text-gray-700">종료 날짜</label>
          <input 
            type="date" 
            value={endDate} 
            onChange={(e) => setEndDate(e.target.value)} 
            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
         <div className='flex items-end'>
            <button 
                onClick={handleSearch} 
                disabled={loading}
                className={`w-full py-2 px-4 rounded-md text-white font-semibold transition duration-150 ${
                    loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
            >
                {loading ? '🔍 검색 중...' : '🔍 데이터 검색 실행'}
            </button>
        </div>
      </div>

      {/* 결과 영역 */}
      <div className="mt-8">
        <h3 className="text-xl font-semibold text-gray-700 mb-4 border-b pb-2">검색 결과 ({results ? results.total : 0}건)</h3>
        
        {loading && (
            <p className="text-center py-10 text-lg text-indigo-600 animate-pulse">데이터를 불러오는 중입니다...</p>
        )}

        {!loading && results && (
          <div>
            <div className='bg-green-50 p-3 rounded-md mb-4 border-l-4 border-green-500'>
                <p className="text-sm text-gray-700">✨ **분석 요약:** 검색된 자료는 주로 '가족 추억'과 관련된 시기입니다. 이 기간의 주요 인물을 중심으로 후속 콘텐츠 제작을 추천합니다.</p>
            </div>

            <div className='overflow-x-auto'>
                <table className="min-w-full bg-white border border-gray-200 shadow-md rounded-lg">
                    <caption className="visually-hidden">검색 결과</caption>
                    <thead>
                        <tr>
                            <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider">ID</th>
                            <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider">제목/콘텐츠 주제</th>
                            <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider">날짜</th>
                            <th className="py-3 px-4 text-left text-sm font-medium text-gray-600 uppercase tracking-wider">활용 가능성</th>
                        </tr>
                    </thead>
                    <tbody>
                        {results.records.map((item) => (
                            <tr key={item.id} className="border-b hover:bg-indigo-50 transition duration-100 cursor-pointer">
                                <td className="py-3 px-4 whitespace-nowrap text-sm font-medium text-gray-900">{item.id}</td>
                                <td className="py-3 px-4 whitespace-normal text-sm text-gray-800">{item.title}</td>
                                <td className="py-3 px-4 whitespace-nowrap text-sm text-gray-500">{item.date}</td>
                                <td className={`py-3 px-4 whitespace-nowrap text-sm font-medium ${
                                    item.relevance === '높음' ? 'text-green-600 bg-green-100' : 
                                    item.relevance === '중간' ? 'text-yellow-600 bg-yellow-100' : 'text-gray-500'
                                }`}>{item.relevance}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default QueryManagerComponent;