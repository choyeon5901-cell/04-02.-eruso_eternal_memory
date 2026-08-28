import React from 'react';
import { Heart, Calendar, MapPin, MessageCircle, Image as ImageIcon } from 'lucide-react';
import './templates.css';

const ClassicTemplate = ({ room, messages, mediaItems }) => {
  return (
    <div className="classic-template">
      {/* Hero Section with Profile */}
      <div className="classic-hero">
        <div className="classic-profile-container">
          {room.image_url && (
            <div className="classic-profile-image">
              <img src={room.image_url} alt={room.deceased?.name || '추모'} />
            </div>
          )}
          <div className="classic-profile-info">
            <h1 className="classic-name">{room.deceased?.name || room.title}</h1>
            {room.deceased?.birth_date && room.deceased?.death_date && (
              <p className="classic-dates">
                {new Date(room.deceased.birth_date).toLocaleDateString('ko-KR')} ~{' '}
                {new Date(room.deceased.death_date).toLocaleDateString('ko-KR')}
              </p>
            )}
            <div className="classic-divider"></div>
            <p className="classic-description">{room.description || room.visitor_message}</p>
          </div>
        </div>
      </div>

      {/* Life Timeline Section */}
      <section className="classic-section">
        <div className="classic-section-header">
          <Calendar className="section-icon" />
          <h2>생애 연표</h2>
        </div>
        <div className="classic-timeline">
          {room.deceased?.life_events && room.deceased.life_events.length > 0 ? (
            room.deceased.life_events.map((event, index) => (
              <div key={index} className="timeline-item">
                <div className="timeline-year">{new Date(event.date).getFullYear()}</div>
                <div className="timeline-content">
                  <h4>{event.title}</h4>
                  <p>{event.description}</p>
                </div>
              </div>
            ))
          ) : (
            <div className="timeline-placeholder">
              <p>생애 연표가 아직 등록되지 않았습니다.</p>
            </div>
          )}
        </div>
      </section>

      {/* Gallery Section */}
      <section className="classic-section classic-gallery-section">
        <div className="classic-section-header">
          <ImageIcon className="section-icon" />
          <h2>추억의 갤러리</h2>
        </div>
        <div className="classic-gallery">
          {mediaItems && mediaItems.length > 0 ? (
            mediaItems.map((media, index) => (
              <div key={index} className="gallery-item">
                {media.media_type === 'image' && (
                  <img src={media.url} alt={media.caption || `추억 ${index + 1}`} />
                )}
                {media.caption && <p className="gallery-caption">{media.caption}</p>}
              </div>
            ))
          ) : (
            <div className="gallery-placeholder">
              <p>추억의 사진이 아직 등록되지 않았습니다.</p>
            </div>
          )}
        </div>
      </section>

      {/* Memorial Messages Section */}
      <section className="classic-section">
        <div className="classic-section-header">
          <MessageCircle className="section-icon" />
          <h2>조문 메시지</h2>
        </div>
        <div className="classic-messages">
          {messages && messages.length > 0 ? (
            messages.map((message, index) => (
              <div key={index} className="message-card">
                <div className="message-header">
                  <span className="message-author">{message.author_name || '익명'}</span>
                  <span className="message-date">
                    {new Date(message.created_at).toLocaleDateString('ko-KR')}
                  </span>
                </div>
                <p className="message-content">{message.content}</p>
              </div>
            ))
          ) : (
            <div className="messages-placeholder">
              <p>아직 작성된 조문 메시지가 없습니다.</p>
            </div>
          )}
        </div>
      </section>

      {/* Funeral Info Section */}
      <section className="classic-section classic-info-section">
        <div className="classic-section-header">
          <MapPin className="section-icon" />
          <h2>장례 정보</h2>
        </div>
        <div className="classic-funeral-info">
          {room.deceased?.funeral_location || room.deceased?.funeral_date ? (
            <>
              {room.deceased.funeral_location && (
                <div className="info-item">
                  <strong>장례식장:</strong>
                  <span>{room.deceased.funeral_location}</span>
                </div>
              )}
              {room.deceased.funeral_date && (
                <div className="info-item">
                  <strong>발인일시:</strong>
                  <span>{new Date(room.deceased.funeral_date).toLocaleString('ko-KR')}</span>
                </div>
              )}
            </>
          ) : (
            <div className="info-placeholder">
              <p>장례 정보가 아직 등록되지 않았습니다.</p>
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="classic-footer">
        <Heart className="footer-icon" />
        <p>영원히 기억하겠습니다</p>
      </footer>
    </div>
  );
};

export default ClassicTemplate;
