import React from 'react';
import { Flower2, Leaf, Sun, Bird, TreeDeciduous } from 'lucide-react';
import './templates.css';

const GardenTemplate = ({ room, messages, mediaItems }) => {
  return (
    <div className="garden-template">
      {/* Garden Header with Nature Theme */}
      <div className="garden-header">
        <div className="garden-decoration">
          <Flower2 className="flower-icon flower-left" />
          <Flower2 className="flower-icon flower-right" />
          <Leaf className="leaf-icon leaf-1" />
          <Leaf className="leaf-icon leaf-2" />
        </div>
        <div className="garden-profile">
          {room.image_url && (
            <div className="garden-photo">
              <img src={room.image_url} alt={room.deceased?.name || '추모'} />
            </div>
          )}
          <h1 className="garden-name">{room.deceased?.name || room.title}</h1>
          {room.deceased?.birth_date && room.deceased?.death_date && (
            <p className="garden-dates">
              <Sun className="sun-icon" />
              {new Date(room.deceased.birth_date).toLocaleDateString('ko-KR')} ~ {new Date(room.deceased.death_date).toLocaleDateString('ko-KR')}
            </p>
          )}
          <p className="garden-message">{room.description || room.visitor_message}</p>
        </div>
      </div>

      {/* Garden Path - Timeline */}
      <section className="garden-section garden-path">
        <div className="garden-section-header">
          <TreeDeciduous className="section-icon" />
          <h2>삶의 여정</h2>
        </div>
        <div className="garden-timeline">
          {room.deceased?.life_events && room.deceased.life_events.length > 0 ? (
            room.deceased.life_events.map((event, index) => (
              <div key={index} className="garden-event">
                <div className="event-marker">
                  <Leaf className="marker-icon" />
                </div>
                <div className="event-content">
                  <span className="event-year">{new Date(event.date).getFullYear()}</span>
                  <h4>{event.title}</h4>
                  <p>{event.description}</p>
                </div>
              </div>
            ))
          ) : (
            <div className="garden-placeholder">
              <p>삶의 여정이 아직 기록되지 않았습니다.</p>
            </div>
          )}
        </div>
      </section>

      {/* Garden Gallery - Nature Frame */}
      <section className="garden-section garden-memories">
        <div className="garden-section-header">
          <Bird className="section-icon" />
          <h2>소중한 순간들</h2>
        </div>
        <div className="garden-gallery">
          {mediaItems && mediaItems.length > 0 ? (
            mediaItems.map((media, index) => (
              <div key={index} className="garden-photo-frame">
                {media.media_type === 'image' && (
                  <>
                    <img src={media.url} alt={media.caption || `추억 ${index + 1}`} />
                    <div className="frame-decoration">
                      <Flower2 className="frame-flower" />
                    </div>
                  </>
                )}
                {media.caption && <p className="photo-caption">{media.caption}</p>}
              </div>
            ))
          ) : (
            <div className="garden-placeholder">
              <p>소중한 순간들이 아직 등록되지 않았습니다.</p>
            </div>
          )}
        </div>
      </section>

      {/* Garden Messages - Like Petals */}
      <section className="garden-section garden-messages-section">
        <div className="garden-section-header">
          <Flower2 className="section-icon" />
          <h2>추모의 말씀</h2>
        </div>
        <div className="garden-messages">
          {messages && messages.length > 0 ? (
            messages.map((message, index) => (
              <div key={index} className="garden-message-card">
                <div className="message-petal">
                  <Flower2 className="petal-icon" />
                </div>
                <div className="message-body">
                  <p className="message-text">{message.content}</p>
                  <div className="message-footer">
                    <span className="message-author">{message.author_name || '익명'}</span>
                    <span className="message-date">
                      {new Date(message.created_at).toLocaleDateString('ko-KR')}
                    </span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="garden-placeholder">
              <p>추모의 말씀이 아직 작성되지 않았습니다.</p>
            </div>
          )}
        </div>
      </section>

      {/* Garden Info Section */}
      <section className="garden-section garden-info-section">
        <div className="garden-section-header">
          <TreeDeciduous className="section-icon" />
          <h2>안내</h2>
        </div>
        <div className="garden-info">
          {room.deceased?.funeral_location || room.deceased?.funeral_date ? (
            <div className="info-box">
              {room.deceased.funeral_location && (
                <div className="info-item">
                  <Leaf className="info-icon" />
                  <div>
                    <strong>장소</strong>
                    <p>{room.deceased.funeral_location}</p>
                  </div>
                </div>
              )}
              {room.deceased.funeral_date && (
                <div className="info-item">
                  <Sun className="info-icon" />
                  <div>
                    <strong>일시</strong>
                    <p>{new Date(room.deceased.funeral_date).toLocaleString('ko-KR')}</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="garden-placeholder">
              <p>안내 정보가 아직 등록되지 않았습니다.</p>
            </div>
          )}
        </div>
      </section>

      {/* Garden Footer */}
      <footer className="garden-footer">
        <div className="footer-decoration">
          <Flower2 className="footer-flower" />
          <Leaf className="footer-leaf" />
        </div>
        <p>자연으로 돌아가 영원한 안식을</p>
      </footer>
    </div>
  );
};

export default GardenTemplate;
